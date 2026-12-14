import React, { useRef } from 'react';
import { FileText, Layers, Mic, Paperclip, Send, Square, X } from 'lucide-react';
import { AttachmentPayload } from '../types';

interface InteractionDockProps {
  inputText: string;
  onInputChange: (val: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  isProcessing: boolean;
  isVoiceActive: boolean;
  isRecordingAudio: boolean;
  onToggleMic: (e?: React.MouseEvent) => void;
  explainerModeEnabled: boolean;
  onToggleExplainerMode: () => void;
  pendingAttachment: AttachmentPayload | null;
  onAttachDocument: (attachment: AttachmentPayload | null) => void;
}

export const InteractionDock: React.FC<InteractionDockProps> = ({
  inputText,
  onInputChange,
  onSubmit,
  isProcessing,
  isVoiceActive,
  isRecordingAudio,
  onToggleMic,
  explainerModeEnabled,
  onToggleExplainerMode,
  pendingAttachment,
  onAttachDocument,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const micActive = isVoiceActive || isRecordingAudio;
  const canSend =
    (Boolean(inputText.trim()) || Boolean(pendingAttachment)) && !isProcessing;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        if (base64) {
          onAttachDocument({
            name: file.name,
            kind: 'image',
            mimeType: file.type || 'image/png',
            dataBase64: base64,
            sizeBytes: file.size,
          });
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    try {
      const text = await file.text();
      onAttachDocument({
        name: file.name,
        kind: 'text',
        mimeType: file.type || 'text/plain',
        textContent: text.slice(0, 14000),
        sizeBytes: file.size,
      });
    } catch {
      onAttachDocument({
        name: file.name,
        kind: 'text',
        mimeType: file.type || 'text/plain',
        textContent: `File selected: ${file.name} (${file.size} bytes).`,
        sizeBytes: file.size,
      });
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative w-full max-w-[580px] mx-auto space-y-2"
    >
      {pendingAttachment && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0A1628] border border-[#2563EB]/30 dark:border-[#22D3EE]/35 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#22D3EE] shrink-0" />
            <span className="font-medium text-[#111111] dark:text-slate-100 truncate">
              {pendingAttachment.name}
            </span>
            <span className="text-[11px] text-[#76767C] dark:text-slate-400 whitespace-nowrap shrink-0">
              Ready to explain
            </span>
          </div>
          <button
            type="button"
            onClick={() => onAttachDocument(null)}
            aria-label="Remove attached file"
            className="p-1 text-[#76767C] hover:text-[#111111] dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
              ? 'bg-[#2563EB] dark:bg-[#06B6D4] text-white'
              : 'bg-[#F7F7F7] dark:bg-zinc-800 text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700'
          }`}
        >
          {isRecordingAudio ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleExplainerMode}
          aria-pressed={explainerModeEnabled}
          aria-label={
            explainerModeEnabled
              ? 'Disable Intelligent Explainer mode'
              : 'Enable Intelligent Explainer mode'
          }
          title="Intelligent Visual Explainer"
          className={`shrink-0 h-10 px-2.5 sm:px-3 rounded-[14px] flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            explainerModeEnabled
              ? 'bg-[#0F213B] dark:bg-[#2563EB] text-white border border-[#2563EB]/40 dark:border-[#22D3EE]/50'
              : 'bg-[#F7F7F7] dark:bg-zinc-800 text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700'
          }`}
        >
          <Layers
            className={`w-3.5 h-3.5 ${
              explainerModeEnabled ? 'text-[#22D3EE]' : 'text-[#2563EB] dark:text-[#38BDF8]'
            }`}
          />
          <span className="hidden sm:inline">Explainer</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.csv,.json,.log,.xml,.html,image/*"
          onChange={handleFileSelected}
          className="hidden"
          aria-label="Upload document or image to explain"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach document or image to explain"
          title="Attach document or image to explain"
          className="shrink-0 h-10 w-10 rounded-[16px] bg-[#F7F7F7] dark:bg-zinc-800 text-[#4A4A4F] dark:text-zinc-300 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700 flex items-center justify-center transition-colors"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <form onSubmit={onSubmit} className="flex-1 flex items-center gap-1.5 min-w-0">
          <input
            type="text"
            value={inputText}
            onChange={(e) => onInputChange(e.target.value)}
            disabled={isProcessing}
            placeholder={
              isProcessing
                ? 'Preparing explanation...'
                : isRecordingAudio
                ? 'Recording — tap mic to send'
                : isVoiceActive
                ? 'Listening...'
                : pendingAttachment
                ? 'Ask what to explain in this file...'
                : explainerModeEnabled
                ? 'Ask to explain any concept, process, or topic...'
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
