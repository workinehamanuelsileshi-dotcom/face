import { useCallback, useRef, useState } from 'react';
import {
  ChartSeriesPoint,
  Message,
  PresentationContextSnapshot,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
} from '../types';

export function useConversationContextManager() {
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesRef = useRef<Message[]>(messages);
  messagesRef.current = messages;

  const sessionIdRef = useRef<string>(`session_${Date.now()}`);

  const appendMessage = useCallback((msg: Message): Message[] => {
    const next = [...messagesRef.current, msg];
    messagesRef.current = next;
    setMessages(next);
    return next;
  }, []);

  const buildPresentationContext = useCallback(
    (params: {
      mode: PresentationMode;
      activeView: PresentationViewType;
      presentation: PresentationPayload | null;
      selectedCardId: string | null;
      selectedChartPoint: ChartSeriesPoint | null;
    }): PresentationContextSnapshot => {
      const { mode, activeView, presentation, selectedCardId, selectedChartPoint } = params;
      const selectedCard = presentation?.cards.find((c) => c.id === selectedCardId) || null;

      return {
        currentMode: mode,
        activeView,
        presentationTitle: presentation?.title,
        presentationTopic: presentation?.topic,
        selectedCardId,
        selectedCardTitle: selectedCard?.title || null,
        selectedChartPoint,
        cardsSummary: presentation?.cards.map((c) => ({
          id: c.id,
          title: c.title,
          kind: c.kind,
        })),
        availableViews: presentation?.availableViews,
      };
    },
    []
  );

  return {
    messages,
    messagesRef,
    sessionIdRef,
    appendMessage,
    buildPresentationContext,
  };
}
