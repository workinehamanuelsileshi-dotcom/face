import React from 'react';
import { Mic, Send, Square } from 'lucide-react';

interface InteractionDockProps {
  inputText: string;
  onInputChange: (val: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  isProcessing: boolean;
  isVoiceActive: boolean;
  isRecordingAudio: boolean;
  onToggleMic: (e?: React.MouseEvent) => void;
}

export const InteractionDock: React.FC<InteractionDockProps> = ({
  inputText,
  onInputChange,
  onSubmit,
  isProcessing,
  isVoiceActive,
  isRecordingAudio,
  onToggleMic,
}) => {
  const micActive = isVoiceActive || isRecordingAudio;
  const canSend = Boolean(inputText.trim()) && !isProcessing;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative w-full max-w-[500px] mx-auto"
    >
      <div className="flex items-center gap-1.5 p-1.5 rounded-[22px] bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 shadow-[0_10px_30px_-14px_rgba(17,17,17,0.1)] dark:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.65)] transition-colors">
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={
            isRecordingAudio
              ? 'Stop and send voice recording'
              : isVoiceActive
              ? 'Stop listening'
              : 'Activate microphone'
          }
          title={
            isRecordingAudio
              ? 'Stop & Send'
              : isVoiceActive
              ? 'Stop Listening'
              : 'Speak'
          }
          className={`shrink-0 h-10 w-10 rounded-[16px] flex items-center justify-center transition-colors ${
            micActive
              ? 'bg-[#647F9B] text-white'
              : 'bg-[#F7F7F7] dark:bg-zinc-800 text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700'
          }`}
        >
          {isRecordingAudio ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        <form onSubmit={onSubmit} className="flex-1 flex items-center gap-1.5 min-w-0">
          <input
            type="text"
            value={inputText}
            onChange={(e) => onInputChange(e.target.value)}
            disabled={isProcessing}
            placeholder={
              isProcessing
                ? 'Thinking...'
                : isRecordingAudio
                ? 'Recording — tap mic to send'
                : isVoiceActive
                ? 'Listening...'
                : 'Speak or write...'
            }
            className="w-full bg-transparent text-sm text-[#111111] dark:text-zinc-100 placeholder-[#A6A6A6] dark:placeholder-zinc-500 focus:outline-none px-2.5 py-2 min-w-0 disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            title="Send"
            className="shrink-0 h-10 w-10 rounded-[16px] bg-[#111111] dark:bg-zinc-100 text-white dark:text-[#111111] flex items-center justify-center hover:opacity-90 disabled:opacity-20 disabled:cursor-not-allowed transition-opacity"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
