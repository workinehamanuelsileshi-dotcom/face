import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AIVoiceName,
  CharacterProfileId,
  CharacterVoiceConfig,
  CommunicationState,
  CompanionDeliveryTone,
  CompanionEmotion,
  ExpressionBlend,
  InteractionEventType,
} from '../types';
import {
  resolveSpeakingContext,
  resolveVoiceIdentity,
} from '../profiles/CharacterProfile';

export interface SpeechCueOptions {
  emotion?: CompanionEmotion;
  tone?: CompanionDeliveryTone;
  pauseBeforeMs?: number;
  blend?: ExpressionBlend;
}

interface VoiceSettingsSnapshot {
  voiceSpeed: number;
  voiceVolume: number;
  voiceExpressiveness?: number;
  characterId?: CharacterProfileId;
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
  audioPromise: Promise<string | null> | null;
}

/**
 * Selects one deterministic browser SpeechSynthesisVoice matching the character's
 * gender and identity hints so fallback audio never switches voices randomly.
 */
export function pickDeterministicBrowserVoice(
  voices: SpeechSynthesisVoice[],
  identity: CharacterVoiceConfig
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = enVoices.length > 0 ? enVoices : voices;

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;

  for (const v of pool) {
    const lower = `${v.name} ${v.voiceURI}`.toLowerCase();
    let score = 0;

    // Prioritize natural / local high-quality voices
    if (v.lang.toLowerCase().startsWith('en-us')) score += 12;
    else if (v.lang.toLowerCase().startsWith('en')) score += 6;
    if (lower.includes('natural')) score += 18;
    if (lower.includes('google')) score += 14;
    if (lower.includes('neural')) score += 12;

    // Strongly penalize opposite-gender voice hints
    if (identity.avoidedGenderHints.some((hint) => lower.includes(hint))) {
      score -= 1000;
    }

    // Rank matching character hints in order
    for (let i = 0; i < identity.fallbackVoiceHints.length; i++) {
      if (lower.includes(identity.fallbackVoiceHints[i])) {
        score += 120 - i * 3;
        break;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
    }
  }

  return bestVoice;
}

/**
 * Breaks overly long single sentences cleanly at natural clause pauses so neither
 * Gemini TTS nor browser Web Speech stalls or truncates mid-thought.
 */
export function splitOversizedSpeechSegment(text: string, maxChars: number = 195): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks: string[] = [];
  let remaining = clean;

  while (remaining.length > maxChars) {
    const windowSlice = remaining.slice(0, maxChars);
    let splitAt = -1;

    // Prefer clause punctuation in the latter half of the window
    const minIdx = Math.floor(maxChars * 0.42);
    for (const sep of ['; ', ' — ', ' - ', ': ', ', ']) {
      const idx = windowSlice.lastIndexOf(sep);
      if (idx >= minIdx) {
        splitAt = idx + sep.length;
        break;
      }
    }

    // Fallback to nearest word boundary
    if (splitAt === -1) {
      const spaceIdx = windowSlice.lastIndexOf(' ');
      splitAt = spaceIdx > 20 ? spaceIdx + 1 : maxChars;
    }

    const head = remaining.slice(0, splitAt).trim();
    if (head) chunks.push(head);
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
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

  // Voice consistency & progressive sentence-level streaming TTS queue state
  const speechGenIdRef = useRef(0);
  const sentenceQueueRef = useRef<QueuedSentenceItem[]>([]);
  const logicalSentenceCounterRef = useRef(0);
  const queueDrainingRef = useRef(false);
  const streamEndedRef = useRef(true);
  const streamOnEndedRef = useRef<(() => void) | undefined>(undefined);
  const streamOnSentenceStartRef = useRef<
    ((index: number, sentence: string, cue?: SpeechCueOptions) => void) | undefined
  >(undefined);
  const ttsAbortControllersRef = useRef<Set<AbortController>>(new Set());

  // Prevent Chromium GC / cancel races and preserve single voice identity
  const activeUtterancesRef = useRef<Set<SpeechSynthesisUtterance>>(new Set());
  const cachedBrowserVoiceRef = useRef<{
    aiVoiceName: AIVoiceName;
    voiceURI: string;
    voice: SpeechSynthesisVoice;
  } | null>(null);
  const ttsCooldownUntilRef = useRef(0);
  const streamLockedProviderRef = useRef<{ genId: number; provider: 'browser' | null }>({
    genId: -1,
    provider: null,
  });
  const lastSpeechCancelAtRef = useRef(0);
  const lastReportedSentenceIdxRef = useRef(-1);

  const stopEnvelopeSync = useCallback(() => {
    if (envelopeRafRef.current !== null) {
      cancelAnimationFrame(envelopeRafRef.current);
      envelopeRafRef.current = null;
    }
    setSpeechAmplitude(0);
  }, []);

  // Resolve and cache one consistent browser voice whenever voice list loads or changes
  const refreshCachedBrowserVoice = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const identity = resolveVoiceIdentity(settingsRef.current.aiVoiceName);
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    // Keep previously locked voiceURI if still present for the same voice identity
    if (
      cachedBrowserVoiceRef.current &&
      cachedBrowserVoiceRef.current.aiVoiceName === identity.voiceName
    ) {
      const stillPresent = voices.find(
        (v) => v.voiceURI === cachedBrowserVoiceRef.current!.voiceURI
      );
      if (stillPresent) {
        cachedBrowserVoiceRef.current.voice = stillPresent;
        return;
      }
    }

    const picked = pickDeterministicBrowserVoice(voices, identity);
    if (picked) {
      cachedBrowserVoiceRef.current = {
        aiVoiceName: identity.voiceName,
        voiceURI: picked.voiceURI,
        voice: picked,
      };
    }
  }, []);

  useEffect(() => {
    refreshCachedBrowserVoice();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const onVoices = () => refreshCachedBrowserVoice();
    synth.addEventListener?.('voiceschanged', onVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', onVoices);
    };
  }, [refreshCachedBrowserVoice, settings.aiVoiceName]);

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
      activeUtterancesRef.current.clear();
      if (currentAudioRef.current) {
        try {
          currentAudioRef.current.pause();
        } catch {}
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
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
      logicalSentenceCounterRef.current = 0;
      lastReportedSentenceIdxRef.current = -1;
      queueDrainingRef.current = false;
      streamEndedRef.current = true;
      streamOnEndedRef.current = undefined;
      streamOnSentenceStartRef.current = undefined;
      streamLockedProviderRef.current = { genId: -1, provider: null };
      abortAllPendingTts();
      stopEnvelopeSync();
      activeUtterancesRef.current.clear();

      if (currentAudioRef.current) {
        try {
          currentAudioRef.current.pause();
          currentAudioRef.current.currentTime = 0;
        } catch {}
        currentAudioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
            window.speechSynthesis.cancel();
            lastSpeechCancelAtRef.current = performance.now();
          }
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
      if (genId !== speechGenIdRef.current) return null;

      // If this generation already fell back to browser speech, stay consistent for all remaining chunks
      if (
        streamLockedProviderRef.current.genId === genId &&
        streamLockedProviderRef.current.provider === 'browser'
      ) {
        return null;
      }

      if (Date.now() < ttsCooldownUntilRef.current) {
        streamLockedProviderRef.current = { genId, provider: 'browser' };
        return null;
      }

      const identity = resolveVoiceIdentity(settingsRef.current.aiVoiceName);

      const attemptOnce = async (timeoutMs: number): Promise<string | null> => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        ttsAbortControllersRef.current.add(controller);
        try {
          const ttsRes = await fetch('/api/assistant/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              text,
              voiceName: identity.voiceName,
              emotion: cue?.emotion || 'neutral',
              tone: cue?.tone || 'casual',
              expressiveness:
                typeof settingsRef.current.voiceExpressiveness === 'number'
                  ? settingsRef.current.voiceExpressiveness
                  : 70,
              characterId: settingsRef.current.characterId,
            }),
          });

          if (genId !== speechGenIdRef.current) {
            return null;
          }

          if (ttsRes.status === 429 || ttsRes.status === 503) {
            let retryAfterMs = ttsRes.status === 429 ? 180_000 : 60_000;
            try {
              const errBody = await ttsRes.json();
              if (typeof errBody?.retryAfterMs === 'number' && errBody.retryAfterMs > 0) {
                retryAfterMs = errBody.retryAfterMs;
              }
            } catch {}
            ttsCooldownUntilRef.current = Date.now() + retryAfterMs;
            streamLockedProviderRef.current = { genId, provider: 'browser' };
            return null;
          }

          if (!ttsRes.ok) {
            return null;
          }

          const ttsData = await ttsRes.json();
          if (ttsData?.audioBase64) {
            return String(ttsData.audioBase64);
          }
          return null;
        } catch (err: any) {
          if (genId === speechGenIdRef.current) {
            if (err?.name === 'AbortError') {
              ttsCooldownUntilRef.current = Date.now() + 45_000;
            }
            streamLockedProviderRef.current = { genId, provider: 'browser' };
          }
          return null;
        } finally {
          clearTimeout(timeoutId);
          ttsAbortControllersRef.current.delete(controller);
        }
      };

      const audio = await attemptOnce(12_500);
      if (audio) return audio;

      // Lock remaining segments of this stream to consistent browser voice rather than switching mid-speech
      if (genId === speechGenIdRef.current) {
        streamLockedProviderRef.current = { genId, provider: 'browser' };
      }
      return null;
    },
    []
  );

  const playSingleSegment = useCallback(
    async (
      text: string,
      base64Wav: string | null,
      genId: number,
      cue?: SpeechCueOptions
    ): Promise<boolean> => {
      if (genId !== speechGenIdRef.current || !settingsRef.current.voiceOutputEnabled) {
        return false;
      }

      const identity = resolveVoiceIdentity(settingsRef.current.aiVoiceName);
      const speakingCtx = resolveSpeakingContext(cue?.emotion, cue?.tone);
      const baseProsody = identity.modeProsody[speakingCtx] || identity.modeProsody.casual;
      const exprNorm =
        typeof settingsRef.current.voiceExpressiveness === 'number'
          ? Math.max(0, Math.min(1, settingsRef.current.voiceExpressiveness / 100))
          : 0.7;
      const exprFactor = 0.2 + exprNorm * 1.15;
      const prosody = {
        rateMult: 1 + (baseProsody.rateMult - 1) * exprFactor,
        pitchOffset: baseProsody.pitchOffset * exprFactor,
      };

      const playBrowserSpeech = () =>
        new Promise<boolean>((resolve) => {
          if (
            genId !== speechGenIdRef.current ||
            typeof window === 'undefined' ||
            !('speechSynthesis' in window)
          ) {
            resolve(false);
            return;
          }

          const synth = window.speechSynthesis;

          const startUtterance = () => {
            if (genId !== speechGenIdRef.current) {
              resolve(false);
              return;
            }
            try {
              refreshCachedBrowserVoice();

              const utterance = new SpeechSynthesisUtterance(text);
              activeUtterancesRef.current.add(utterance);

              const targetRate =
                (settingsRef.current.voiceSpeed || identity.baseRate) * prosody.rateMult;
              utterance.rate = Math.max(0.65, Math.min(1.65, targetRate));
              utterance.volume = Math.max(0, Math.min(1, settingsRef.current.voiceVolume));
              utterance.pitch = Math.max(
                0.75,
                Math.min(1.35, identity.basePitch + prosody.pitchOffset)
              );

              if (
                cachedBrowserVoiceRef.current &&
                cachedBrowserVoiceRef.current.aiVoiceName === identity.voiceName
              ) {
                utterance.voice = cachedBrowserVoiceRef.current.voice;
              } else {
                const fallback = pickDeterministicBrowserVoice(synth.getVoices(), identity);
                if (fallback) {
                  utterance.voice = fallback;
                  cachedBrowserVoiceRef.current = {
                    aiVoiceName: identity.voiceName,
                    voiceURI: fallback.voiceURI,
                    voice: fallback,
                  };
                }
              }

              let settled = false;
              let started = false;
              let decayTimer: ReturnType<typeof setTimeout> | null = null;
              let wordPulseTimer: ReturnType<typeof setInterval> | null = null;
              let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

              const wordCount = Math.max(1, text.split(/\s+/).length);
              const estimatedDurationMs = Math.max(
                7500,
                Math.round((wordCount * 680) / Math.max(0.65, utterance.rate)) + 4500
              );
              const watchdogTimer = setTimeout(() => {
                finish(started);
              }, estimatedDurationMs);

              const finish = (ok: boolean) => {
                if (settled) return;
                settled = true;
                activeUtterancesRef.current.delete(utterance);
                if (decayTimer) clearTimeout(decayTimer);
                if (wordPulseTimer) clearInterval(wordPulseTimer);
                if (keepAliveTimer) clearInterval(keepAliveTimer);
                clearTimeout(watchdogTimer);
                resolve(ok);
              };

              utterance.onstart = () => {
                if (genId !== speechGenIdRef.current) {
                  finish(false);
                  return;
                }
                started = true;
                if (!isSpeakingRef.current) {
                  isSpeakingRef.current = true;
                  setIsSpeaking(true);
                  onStateEvent('AI_STARTS_RESPONSE');
                }
                setSpeechAmplitude(0.46);

                // Smooth fallback syllable envelope between onboundary events
                wordPulseTimer = setInterval(() => {
                  if (genId !== speechGenIdRef.current || !isSpeakingRef.current) return;
                  setSpeechAmplitude((prev) =>
                    prev > 0.35 ? 0.24 + Math.random() * 0.25 : 0.42 + Math.random() * 0.32
                  );
                }, 130);

                // Guard against Chromium >14s pause bug
                keepAliveTimer = setInterval(() => {
                  try {
                    if (synth.speaking && !synth.paused) {
                      synth.pause();
                      synth.resume();
                    }
                  } catch {}
                }, 10000);
              };

              utterance.onboundary = () => {
                if (genId !== speechGenIdRef.current) return;
                setSpeechAmplitude(0.48 + Math.random() * 0.42);
                if (decayTimer) clearTimeout(decayTimer);
                decayTimer = setTimeout(() => {
                  if (isSpeakingRef.current && genId === speechGenIdRef.current) {
                    setSpeechAmplitude(0.24);
                  }
                }, 145);
              };

              utterance.onend = () => {
                finish(true);
              };

              utterance.onerror = (evt: any) => {
                const errType = String(evt?.error || '');
                // Never treat intentional cancel/interruption as failure
                if (errType === 'interrupted' || errType === 'canceled') {
                  finish(false);
                } else {
                  finish(false);
                }
              };

              // Important: do NOT call synth.cancel() here — queued utterances must chain smoothly!
              synth.speak(utterance);
            } catch {
              resolve(false);
            }
          };

          // Wait briefly only if an explicit cancel() happened in the last 55ms
          const sinceCancel = performance.now() - lastSpeechCancelAtRef.current;
          if (sinceCancel < 55) {
            setTimeout(startUtterance, 55 - sinceCancel);
          } else {
            startUtterance();
          }
        });

      if (base64Wav) {
        const envelope = buildWavAmplitudeEnvelope(base64Wav, 50);
        const audio = new Audio(`data:audio/wav;base64,${base64Wav}`);
        audio.playbackRate = Math.max(
          0.65,
          Math.min(1.65, (settingsRef.current.voiceSpeed || identity.baseRate) * prosody.rateMult)
        );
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
          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            if (currentAudioRef.current === audio) currentAudioRef.current = null;
            resolve(ok);
          };

          audio.onplay = () => {
            if (genId !== speechGenIdRef.current) {
              audio.pause();
              finish(false);
              return;
            }
            if (!isSpeakingRef.current) {
              isSpeakingRef.current = true;
              setIsSpeaking(true);
              onStateEvent('AI_STARTS_RESPONSE');
            }
            startEnvelopeLoop();
          };
          audio.onended = () => finish(true);
          audio.onerror = () => finish(false);
          audio.play().catch(() => finish(false));
        });

        if (played) return true;
        // If audio element failed mid-stream, fall back cleanly & lock stream consistency
        streamLockedProviderRef.current = { genId, provider: 'browser' };
      }

      return await playBrowserSpeech();
    },
    [onStateEvent, refreshCachedBrowserVoice, stopEnvelopeSync]
  );

  const drainSentenceQueue = useCallback(
    async (genId: number) => {
      if (queueDrainingRef.current) return;
      queueDrainingRef.current = true;

      let consecutivePlaybackFailures = 0;

      try {
        while (genId === speechGenIdRef.current) {
          const next = sentenceQueueRef.current.shift();
          if (!next) {
            if (streamEndedRef.current) break;
            await new Promise((r) => setTimeout(r, 40));
            continue;
          }

          const lockedBefore = streamLockedProviderRef.current;
          const shouldUseBrowser =
            (lockedBefore.genId === genId && lockedBefore.provider === 'browser') ||
            Date.now() < ttsCooldownUntilRef.current;

          const resolvedWav = shouldUseBrowser
            ? null
            : await (next.audioPromise ?? fetchTtsWav(next.text, genId, next.cue));
          if (genId !== speechGenIdRef.current) break;

          const locked = streamLockedProviderRef.current;
          const wav =
            locked.genId === genId && locked.provider === 'browser' ? null : resolvedWav;

          // Prefetch only the single next queued segment while the current WAV plays
          if (
            wav &&
            sentenceQueueRef.current.length > 0 &&
            sentenceQueueRef.current[0].audioPromise === null &&
            !(locked.genId === genId && locked.provider === 'browser') &&
            Date.now() >= ttsCooldownUntilRef.current
          ) {
            const upcoming = sentenceQueueRef.current[0];
            upcoming.audioPromise = fetchTtsWav(upcoming.text, genId, upcoming.cue);
          }

          if (next.cue?.pauseBeforeMs && next.cue.pauseBeforeMs > 0) {
            const beatMs = Math.min(320, Math.max(0, next.cue.pauseBeforeMs));
            await new Promise((r) => setTimeout(r, beatMs));
            if (genId !== speechGenIdRef.current) break;
          }

          if (next.index !== lastReportedSentenceIdxRef.current) {
            lastReportedSentenceIdxRef.current = next.index;
            streamOnSentenceStartRef.current?.(next.index, next.text, next.cue);
          }

          const ok = await playSingleSegment(next.text, wav, genId, next.cue);
          if (!ok && genId === speechGenIdRef.current) {
            consecutivePlaybackFailures += 1;
            if (consecutivePlaybackFailures >= 2) {
              onVoiceError(
                'Voice playback could not start in this browser. The written explanation remains available on screen.'
              );
            }
          } else {
            consecutivePlaybackFailures = 0;
          }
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
    [onStateEvent, onVoiceError, playSingleSegment, stopEnvelopeSync]
  );

  const beginSpeechStream = useCallback(
    (
      onAllEnded?: () => void,
      onSentenceStart?: (index: number, sentence: string, cue?: SpeechCueOptions) => void
    ) => {
      stopSpeaking(false);
      const genId = ++speechGenIdRef.current;
      sentenceQueueRef.current = [];
      logicalSentenceCounterRef.current = 0;
      lastReportedSentenceIdxRef.current = -1;
      streamLockedProviderRef.current = { genId, provider: null };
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

      const logicalIdx = logicalSentenceCounterRef.current++;
      const subChunks = splitOversizedSpeechSegment(clean, 195);

      for (let i = 0; i < subChunks.length; i++) {
        const subText = subChunks[i];
        const subCue: SpeechCueOptions | undefined =
          i === 0 ? cue : cue ? { ...cue, pauseBeforeMs: 0 } : undefined;
        const canEagerFetch =
          !queueDrainingRef.current &&
          sentenceQueueRef.current.length === 0 &&
          !(
            streamLockedProviderRef.current.genId === genId &&
            streamLockedProviderRef.current.provider === 'browser'
          ) &&
          Date.now() >= ttsCooldownUntilRef.current;
        sentenceQueueRef.current.push({
          text: subText,
          index: logicalIdx,
          cue: subCue,
          audioPromise: canEagerFetch ? fetchTtsWav(subText, genId, subCue) : null,
        });
      }

      void drainSentenceQueue(genId);
    },
    [drainSentenceQueue, fetchTtsWav]
  );

  const finishSpeechStream = useCallback((genId: number) => {
    if (genId !== speechGenIdRef.current) return;
    streamEndedRef.current = true;
    if (!queueDrainingRef.current && sentenceQueueRef.current.length === 0) {
      const cb = streamOnEndedRef.current;
      streamOnEndedRef.current = undefined;
      streamOnSentenceStartRef.current = undefined;
      cb?.();
    }
  }, []);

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
      logicalSentenceCounterRef.current = 0;
      lastReportedSentenceIdxRef.current = -1;
      streamLockedProviderRef.current = { genId, provider: null };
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
        const segments = splitOversizedSpeechSegment(text, 195);
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          const eagerFetch = i === 0 && Date.now() >= ttsCooldownUntilRef.current;
          sentenceQueueRef.current.push({
            text: seg,
            index: 0,
            cue: { emotion, tone },
            audioPromise: eagerFetch ? fetchTtsWav(seg, genId, { emotion, tone }) : null,
          });
        }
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
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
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
          const errMessage =
            err?.message || 'Voice transcription failed. You can also type below.';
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
      const errMessage =
        'Microphone permission unavailable. Allow microphone access or type below.';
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
          const errMessage =
            'Microphone permission blocked. Allow mic access or type below.';
          isVoiceActiveRef.current = false;
          setIsVoiceActive(false);
          setInterimTranscript('');
          onStateEvent('REQUEST_FAILURE', undefined, errMessage);
          onVoiceError(errMessage);
          return;
        }

        if (
          errCode === 'network' ||
          errCode === 'service-not-allowed' ||
          errCode === 'aborted'
        ) {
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
  }, [
    onStateEvent,
    onTranscriptReady,
    onUserFinishedSpeaking,
    onVoiceError,
    startAudioRecorder,
    stopSpeaking,
  ]);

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
