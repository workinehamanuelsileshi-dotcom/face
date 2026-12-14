import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AIVoiceName,
  CommunicationState,
  CompanionDeliveryTone,
  CompanionEmotion,
  ExpressionBlend,
  InteractionEventType,
} from '../types';

export interface SpeechCueOptions {
  emotion?: CompanionEmotion;
  tone?: CompanionDeliveryTone;
  pauseBeforeMs?: number;
  blend?: ExpressionBlend;
}

interface VoiceSettingsSnapshot {
  voiceSpeed: number;
  voiceVolume: number;
  autoListen: boolean;
  aiVoiceName: AIVoiceName;
  voiceOutputEnabled: boolean;
}

interface UseVoiceInteractionOptions {
  settings: VoiceSettingsSnapshot;
  onTranscriptReady: (transcript: string) => void;
  onUserFinishedSpeaking?: () => void;
  onStateEvent: (
    event: InteractionEventType,
    _emotion?: CommunicationState,
    errorMessage?: string
  ) => void;
  onVoiceError: (message: string) => void;
}

interface QueuedSentenceItem {
  text: string;
  index: number;
  cue?: SpeechCueOptions;
  audioPromise: Promise<string | null>;
}

/**
 * Extracts a lightweight 50Hz RMS amplitude envelope directly from base64 PCM WAV bytes
 * so speaking mouth animation synchronizes accurately with generated speech playback.
 */
function buildWavAmplitudeEnvelope(base64Wav: string, fps: number = 50): number[] {
  try {
    const binary = atob(base64Wav);
    const len = binary.length;
    if (len < 44) return [];

    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const view = new DataView(bytes.buffer);
    if (
      view.getUint32(0, false) !== 0x52494646 ||
      view.getUint32(8, false) !== 0x57415645
    ) {
      return [];
    }

    const numChannels = Math.max(1, view.getUint16(22, true));
    const sampleRate = Math.max(8000, view.getUint32(24, true));
    const bitsPerSample = view.getUint16(34, true) || 16;

    let offset = 12;
    let dataStart = 44;
    let dataSize = len - 44;
    while (offset + 8 <= len) {
      const chunkId = view.getUint32(offset, false);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 0x64617461) {
        dataStart = offset + 8;
        dataSize = Math.min(chunkSize, len - dataStart);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (bitsPerSample !== 16 || dataSize < 4) return [];

    const bytesPerFrame = 2 * numChannels;
    const totalFrames = Math.floor(dataSize / bytesPerFrame);
    const framesPerBucket = Math.max(1, Math.floor(sampleRate / fps));
    const envelope: number[] = [];

    for (let startFrame = 0; startFrame < totalFrames; startFrame += framesPerBucket) {
      const endFrame = Math.min(totalFrames, startFrame + framesPerBucket);
      let sumSq = 0;
      let count = 0;
      for (let f = startFrame; f < endFrame; f += 2) {
        const sampleOffset = dataStart + f * bytesPerFrame;
        if (sampleOffset + 1 >= len) break;
        const sample = view.getInt16(sampleOffset, true) / 32768;
        sumSq += sample * sample;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      const normalized = Math.max(0, Math.min(1, (rms - 0.015) / 0.22));
      envelope.push(normalized);
    }

    return envelope;
  } catch {
    return [];
  }
}

export function useVoiceInteractionController({
  settings,
  onTranscriptReady,
  onUserFinishedSpeaking,
  onStateEvent,
  onVoiceError,
}: UseVoiceInteractionOptions) {
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechAmplitude, setSpeechAmplitude] = useState(0);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const recognitionRef = useRef<any>(null);
  const isVoiceActiveRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const useRecorderFallbackRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const envelopeRafRef = useRef<number | null>(null);
  const lastStateRef = useRef<CommunicationState>('idle');

  // Progressive sentence-level streaming TTS queue state
  const speechGenIdRef = useRef(0);
  const sentenceQueueRef = useRef<QueuedSentenceItem[]>([]);
  const queueSentenceCounterRef = useRef(0);
  const queueDrainingRef = useRef(false);
  const streamEndedRef = useRef(true);
  const streamOnEndedRef = useRef<(() => void) | undefined>(undefined);
  const streamOnSentenceStartRef = useRef<
    ((index: number, sentence: string, cue?: SpeechCueOptions) => void) | undefined
  >(undefined);
  const ttsAbortControllersRef = useRef<Set<AbortController>>(new Set());

  const stopEnvelopeSync = useCallback(() => {
    if (envelopeRafRef.current !== null) {
      cancelAnimationFrame(envelopeRafRef.current);
      envelopeRafRef.current = null;
    }
    setSpeechAmplitude(0);
  }, []);

  useEffect(() => {
    if (currentAudioRef.current) {
      currentAudioRef.current.volume = Math.max(0, Math.min(1, settings.voiceVolume));
      currentAudioRef.current.playbackRate = settings.voiceSpeed;
    }
  }, [settings.voiceVolume, settings.voiceSpeed]);

  const abortAllPendingTts = useCallback(() => {
    for (const ctrl of ttsAbortControllersRef.current) {
      try {
        ctrl.abort();
      } catch {}
    }
    ttsAbortControllersRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      speechGenIdRef.current++;
      abortAllPendingTts();
      stopEnvelopeSync();
      if (currentAudioRef.current) {
        try {
          currentAudioRef.current.pause();
        } catch {}
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [abortAllPendingTts, stopEnvelopeSync]);

  const stopSpeaking = useCallback(
    (fromInterrupt: boolean = false) => {
      speechGenIdRef.current++;
      sentenceQueueRef.current = [];
      queueSentenceCounterRef.current = 0;
      queueDrainingRef.current = false;
      streamEndedRef.current = true;
      streamOnEndedRef.current = undefined;
      streamOnSentenceStartRef.current = undefined;
      abortAllPendingTts();
      stopEnvelopeSync();

      if (currentAudioRef.current) {
        try {
          currentAudioRef.current.pause();
          currentAudioRef.current.currentTime = 0;
        } catch {}
        currentAudioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      if (fromInterrupt) {
        onStateEvent('USER_INTERRUPTS');
      }
    },
    [abortAllPendingTts, onStateEvent, stopEnvelopeSync]
  );

  const fetchTtsWav = useCallback(
    async (text: string, genId: number, cue?: SpeechCueOptions): Promise<string | null> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5200);
      ttsAbortControllersRef.current.add(controller);

      try {
        const ttsRes = await fetch('/api/assistant/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text,
            voiceName: settingsRef.current.aiVoiceName || 'Kore',
            emotion: cue?.emotion || 'happy',
            tone: cue?.tone || 'warm',
          }),
        });
        if (genId !== speechGenIdRef.current || !ttsRes.ok) return null;
        const ttsData = await ttsRes.json();
        return ttsData.audioBase64 || null;
      } catch {
        return null;
      } finally {
        clearTimeout(timeoutId);
        ttsAbortControllersRef.current.delete(controller);
      }
    },
    []
  );

  const playSingleSegment = useCallback(
    async (text: string, base64Wav: string | null, genId: number): Promise<void> => {
      if (genId !== speechGenIdRef.current || !settingsRef.current.voiceOutputEnabled) {
        return;
      }

      const playBrowserSpeech = () =>
        new Promise<void>((resolve) => {
          if (genId !== speechGenIdRef.current || !('speechSynthesis' in window)) {
            resolve();
            return;
          }
          try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = settingsRef.current.voiceSpeed;
            utterance.volume = Math.max(0, Math.min(1, settingsRef.current.voiceVolume));
            utterance.pitch = 1.0;

            const voices = window.speechSynthesis.getVoices();
            const naturalVoice =
              voices.find(
                (v) =>
                  v.lang.startsWith('en') &&
                  (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha'))
              ) || voices.find((v) => v.lang.startsWith('en'));
            if (naturalVoice) utterance.voice = naturalVoice;

            let decayTimer: ReturnType<typeof setTimeout> | null = null;

            utterance.onstart = () => {
              if (genId !== speechGenIdRef.current) return;
              if (!isSpeakingRef.current) {
                isSpeakingRef.current = true;
                setIsSpeaking(true);
                onStateEvent('AI_STARTS_RESPONSE');
              }
              setSpeechAmplitude(0.45);
            };

            utterance.onboundary = () => {
              if (genId !== speechGenIdRef.current) return;
              setSpeechAmplitude(0.45 + Math.random() * 0.45);
              if (decayTimer) clearTimeout(decayTimer);
              decayTimer = setTimeout(() => {
                if (isSpeakingRef.current && genId === speechGenIdRef.current) {
                  setSpeechAmplitude(0.18);
                }
              }, 140);
            };

            utterance.onend = () => {
              if (decayTimer) clearTimeout(decayTimer);
              resolve();
            };
            utterance.onerror = () => {
              if (decayTimer) clearTimeout(decayTimer);
              resolve();
            };

            window.speechSynthesis.speak(utterance);
          } catch {
            resolve();
          }
        });

      if (base64Wav) {
        const envelope = buildWavAmplitudeEnvelope(base64Wav, 50);
        const audio = new Audio(`data:audio/wav;base64,${base64Wav}`);
        audio.playbackRate = settingsRef.current.voiceSpeed || 1.0;
        audio.volume = Math.max(0, Math.min(1, settingsRef.current.voiceVolume));
        currentAudioRef.current = audio;

        const startEnvelopeLoop = () => {
          stopEnvelopeSync();
          const step = () => {
            if (
              genId !== speechGenIdRef.current ||
              !isSpeakingRef.current ||
              !currentAudioRef.current
            ) {
              return;
            }
            if (envelope.length > 0) {
              const idx = Math.min(
                envelope.length - 1,
                Math.max(0, Math.floor(currentAudioRef.current.currentTime * 50))
              );
              setSpeechAmplitude(envelope[idx]);
            } else {
              setSpeechAmplitude(0.35 + Math.sin(performance.now() * 0.015) * 0.2);
            }
            envelopeRafRef.current = requestAnimationFrame(step);
          };
          envelopeRafRef.current = requestAnimationFrame(step);
        };

        const played = await new Promise<boolean>((resolve) => {
          audio.onplay = () => {
            if (genId !== speechGenIdRef.current) {
              audio.pause();
              resolve(true);
              return;
            }
            if (!isSpeakingRef.current) {
              isSpeakingRef.current = true;
              setIsSpeaking(true);
              onStateEvent('AI_STARTS_RESPONSE');
            }
            startEnvelopeLoop();
          };
          audio.onended = () => {
            if (currentAudioRef.current === audio) currentAudioRef.current = null;
            resolve(true);
          };
          audio.onerror = () => {
            if (currentAudioRef.current === audio) currentAudioRef.current = null;
            resolve(false);
          };
          audio.play().catch(() => resolve(false));
        });

        if (played) return;
      }

      await playBrowserSpeech();
    },
    [onStateEvent, stopEnvelopeSync]
  );

  const drainSentenceQueue = useCallback(
    async (genId: number) => {
      if (queueDrainingRef.current) return;
      queueDrainingRef.current = true;

      try {
        while (genId === speechGenIdRef.current) {
          const next = sentenceQueueRef.current.shift();
          if (!next) {
            if (streamEndedRef.current) break;
            // Wait briefly for next streamed sentence chunk
            await new Promise((r) => setTimeout(r, 40));
            continue;
          }

          const wav = await next.audioPromise;
          if (genId !== speechGenIdRef.current) break;

          if (next.cue?.pauseBeforeMs && next.cue.pauseBeforeMs > 0) {
            const beatMs = Math.min(320, Math.max(0, next.cue.pauseBeforeMs));
            await new Promise((r) => setTimeout(r, beatMs));
            if (genId !== speechGenIdRef.current) break;
          }

          streamOnSentenceStartRef.current?.(next.index, next.text, next.cue);
          await playSingleSegment(next.text, wav, genId);
        }
      } finally {
        if (genId === speechGenIdRef.current) {
          queueDrainingRef.current = false;
          stopEnvelopeSync();
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          if (isVoiceActiveRef.current) {
            onStateEvent('USER_STARTS_VOICE');
          } else {
            onStateEvent('AI_FINISHES_RESPONSE');
          }
          const cb = streamOnEndedRef.current;
          streamOnEndedRef.current = undefined;
          streamOnSentenceStartRef.current = undefined;
          cb?.();
        }
      }
    },
    [onStateEvent, playSingleSegment, stopEnvelopeSync]
  );

  const beginSpeechStream = useCallback(
    (
      onAllEnded?: () => void,
      onSentenceStart?: (index: number, sentence: string, cue?: SpeechCueOptions) => void
    ) => {
      stopSpeaking(false);
      const genId = ++speechGenIdRef.current;
      sentenceQueueRef.current = [];
      queueSentenceCounterRef.current = 0;
      streamEndedRef.current = false;
      streamOnEndedRef.current = onAllEnded;
      streamOnSentenceStartRef.current = onSentenceStart;
      return genId;
    },
    [stopSpeaking]
  );

  const enqueueSpeechSentence = useCallback(
    (sentence: string, genId: number, cue?: SpeechCueOptions) => {
      const clean = sentence.trim();
      if (!clean || !settingsRef.current.voiceOutputEnabled) return;
      if (genId !== speechGenIdRef.current) return;

      const idx = queueSentenceCounterRef.current++;
      const audioPromise = fetchTtsWav(clean, genId, cue);
      sentenceQueueRef.current.push({ text: clean, index: idx, cue, audioPromise });
      void drainSentenceQueue(genId);
    },
    [drainSentenceQueue, fetchTtsWav]
  );

  const finishSpeechStream = useCallback(
    (genId: number) => {
      if (genId !== speechGenIdRef.current) return;
      streamEndedRef.current = true;
      if (!queueDrainingRef.current && sentenceQueueRef.current.length === 0) {
        const cb = streamOnEndedRef.current;
        streamOnEndedRef.current = undefined;
        streamOnSentenceStartRef.current = undefined;
        cb?.();
      }
    },
    []
  );

  const speakText = useCallback(
    async (
      text: string,
      options?: {
        preloadedAudioBase64?: string | null;
        onEnded?: () => void;
        emotion?: CompanionEmotion;
        tone?: CompanionDeliveryTone;
      }
    ) => {
      const { preloadedAudioBase64, onEnded, emotion, tone } = options || {};
      lastStateRef.current = 'idle';
      stopSpeaking(false);

      if (!settingsRef.current.voiceOutputEnabled || !text.trim()) {
        onStateEvent('AI_UNDERSTOOD');
        onEnded?.();
        return;
      }

      const genId = ++speechGenIdRef.current;
      streamEndedRef.current = true;
      streamOnEndedRef.current = onEnded;

      if (preloadedAudioBase64) {
        sentenceQueueRef.current.push({
          text,
          index: 0,
          cue: { emotion, tone },
          audioPromise: Promise.resolve(preloadedAudioBase64),
        });
      } else {
        sentenceQueueRef.current.push({
          text,
          index: 0,
          cue: { emotion, tone },
          audioPromise: fetchTtsWav(text, genId, { emotion, tone }),
        });
      }
      await drainSentenceQueue(genId);
    },
    [drainSentenceQueue, fetchTtsWav, onStateEvent, stopSpeaking]
  );

  const startAudioRecorder = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsRecordingAudio(false);
        setIsVoiceActive(false);
        isVoiceActiveRef.current = false;

        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (audioBlob.size < 400) {
          onStateEvent('RECOVER_IDLE');
          setInterimTranscript('');
          return;
        }

        onUserFinishedSpeaking?.();
        onStateEvent('USER_SUBMITS_MESSAGE');
        setInterimTranscript('Transcribing your voice...');

        try {
          const reader = new FileReader();
          const base64Audio: string = await new Promise((resolve, reject) => {
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(audioBlob);
          });

          const trRes = await fetch('/api/assistant/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64Audio,
              mimeType: recorder.mimeType || 'audio/webm',
            }),
          });

          const trData = await trRes.json();
          if (!trRes.ok || !trData.transcript) {
            throw new Error(trData.error || 'Could not transcribe voice recording.');
          }

          setInterimTranscript('');
          onTranscriptReady(trData.transcript);
        } catch (err: any) {
          const errMessage = err?.message || 'Voice transcription failed. You can also type below.';
          setInterimTranscript('');
          onStateEvent('REQUEST_FAILURE', undefined, errMessage);
          onVoiceError(errMessage);
        }
      };

      recorder.start();
      setIsRecordingAudio(true);
      setIsVoiceActive(true);
      isVoiceActiveRef.current = true;
      onStateEvent('USER_STARTS_VOICE');
      setInterimTranscript('Listening... Tap mic again to send.');
    } catch {
      const errMessage = 'Microphone permission unavailable. Allow microphone access or type below.';
      setIsRecordingAudio(false);
      setIsVoiceActive(false);
      isVoiceActiveRef.current = false;
      onStateEvent('REQUEST_FAILURE', undefined, errMessage);
      onVoiceError(errMessage);
    }
  }, [onStateEvent, onTranscriptReady, onUserFinishedSpeaking, onVoiceError]);

  const stopListening = useCallback(() => {
    isVoiceActiveRef.current = false;
    setIsVoiceActive(false);
    setInterimTranscript('');

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    if (!isSpeakingRef.current) {
      onStateEvent('RECOVER_IDLE', lastStateRef.current);
    }
  }, [onStateEvent]);

  const startListening = useCallback(() => {
    stopSpeaking(false);

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition || useRecorderFallbackRef.current) {
      void startAudioRecorder();
      return;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      let receivedFinal = false;

      recognition.onstart = () => {
        isVoiceActiveRef.current = true;
        setIsVoiceActive(true);
        onStateEvent('USER_STARTS_VOICE');
        setInterimTranscript('Listening... Speak now');
      };

      recognition.onresult = (event: any) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        if (interim) setInterimTranscript(interim);
        if (finalText.trim()) {
          receivedFinal = true;
          isVoiceActiveRef.current = false;
          setIsVoiceActive(false);
          setInterimTranscript('');
          onUserFinishedSpeaking?.();
          onTranscriptReady(finalText.trim());
        }
      };

      recognition.onerror = (event: any) => {
        const errCode = event.error;
        if (errCode === 'not-allowed' || errCode === 'audio-capture') {
          const errMessage = 'Microphone permission blocked. Allow mic access or type below.';
          isVoiceActiveRef.current = false;
          setIsVoiceActive(false);
          setInterimTranscript('');
          onStateEvent('REQUEST_FAILURE', undefined, errMessage);
          onVoiceError(errMessage);
          return;
        }

        if (errCode === 'network' || errCode === 'service-not-allowed' || errCode === 'aborted') {
          if (!receivedFinal && isVoiceActiveRef.current) {
            useRecorderFallbackRef.current = true;
            isVoiceActiveRef.current = false;
            setIsVoiceActive(false);
            setInterimTranscript('');
            void startAudioRecorder();
          }
        }
      };

      recognition.onend = () => {
        if (!receivedFinal && !isSpeakingRef.current) {
          if (
            isVoiceActiveRef.current &&
            settingsRef.current.autoListen &&
            !useRecorderFallbackRef.current
          ) {
            try {
              recognition.start();
              return;
            } catch {}
          }
          isVoiceActiveRef.current = false;
          setIsVoiceActive(false);
          setInterimTranscript('');
          onStateEvent('RECOVER_IDLE', lastStateRef.current);
        }
      };

      isVoiceActiveRef.current = true;
      setIsVoiceActive(true);
      recognition.start();
    } catch {
      useRecorderFallbackRef.current = true;
      void startAudioRecorder();
    }
  }, [onStateEvent, onTranscriptReady, onUserFinishedSpeaking, onVoiceError, startAudioRecorder, stopSpeaking]);

  const abortRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
    }
  }, []);

  const toggleMic = useCallback(() => {
    if (isRecordingAudio || isVoiceActive) {
      stopListening();
    } else {
      startListening();
    }
  }, [isRecordingAudio, isVoiceActive, startListening, stopListening]);

  return {
    isVoiceActive,
    isRecordingAudio,
    isSpeaking,
    interimTranscript,
    speechAmplitude,
    startListening,
    stopListening,
    toggleMic,
    speakText,
    beginSpeechStream,
    enqueueSpeechSentence,
    finishSpeechStream,
    stopSpeaking,
    abortRecognition,
  };
}
