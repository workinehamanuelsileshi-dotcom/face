import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  CommunicationState,
  ExpressionBlend,
  InteractionEventType,
} from '../types';
import { getCommunicationStateConfig } from '../engines/FaceExpressionEngine';

interface ControllerState {
  state: CommunicationState;
  acknowledgmentNonce: number;
  errorMessage: string | null;
}

type ControllerAction =
  | { type: 'TRANSITION'; event: InteractionEventType; errorMessage?: string }
  | { type: 'CLICK_ACKNOWLEDGE' }
  | { type: 'SETTLE_IDLE' };

const DEFAULT_IDLE_BLEND: ExpressionBlend = {
  primary: 'neutral',
  secondary: 'happy',
  secondaryWeight: 0.18,
  intensity: 0.78,
  deliveryTone: 'casual',
};

function controllerReducer(
  prev: ControllerState,
  action: ControllerAction
): ControllerState {
  switch (action.type) {
    case 'TRANSITION':
      switch (action.event) {
        case 'USER_STARTS_VOICE':
          return {
            ...prev,
            state: 'listening',
            errorMessage: null,
          };
        case 'USER_SUBMITS_MESSAGE':
          return {
            ...prev,
            state: 'thinking',
            errorMessage: null,
          };
        case 'AI_UNDERSTOOD':
          return {
            ...prev,
            state: 'understanding',
            acknowledgmentNonce: prev.acknowledgmentNonce + 1,
            errorMessage: null,
          };
        case 'AI_STARTS_RESPONSE':
          return {
            ...prev,
            state: 'speaking',
            errorMessage: null,
          };
        case 'AI_FINISHES_RESPONSE':
        case 'USER_INTERRUPTS':
        case 'RECOVER_IDLE':
          return {
            ...prev,
            state: 'idle',
          };
        case 'REQUEST_FAILURE':
          return {
            ...prev,
            state: 'idle',
            errorMessage:
              action.errorMessage || 'Unable to complete the request. Please try again.',
          };
      }
      return prev;

    case 'CLICK_ACKNOWLEDGE':
      if (prev.state !== 'idle') return prev;
      return {
        ...prev,
        state: 'understanding',
        acknowledgmentNonce: prev.acknowledgmentNonce + 1,
      };

    case 'SETTLE_IDLE':
      if (prev.state !== 'understanding') return prev;
      return {
        ...prev,
        state: 'idle',
      };

    default:
      return prev;
  }
}

export function useFaceController() {
  const [controller, dispatch] = useReducer(controllerReducer, {
    state: 'idle',
    acknowledgmentNonce: 0,
    errorMessage: null,
  });

  const [expressionBlend, setExpressionBlend] =
    useState<ExpressionBlend>(DEFAULT_IDLE_BLEND);

  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expressionSettleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const clearExpressionSettle = useCallback(() => {
    if (expressionSettleRef.current) {
      clearTimeout(expressionSettleRef.current);
      expressionSettleRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSettleTimer();
      clearExpressionSettle();
    };
  }, [clearExpressionSettle, clearSettleTimer]);

  const sendEvent = useCallback(
    (event: InteractionEventType, _emotion?: unknown, errorMessage?: string) => {
      clearSettleTimer();
      clearExpressionSettle();
      dispatch({ type: 'TRANSITION', event, errorMessage });

      if (event === 'USER_STARTS_VOICE') {
        setExpressionBlend({
          primary: 'listening',
          secondary: 'curious',
          secondaryWeight: 0.25,
          intensity: 0.88,
          deliveryTone: 'warm',
        });
      } else if (event === 'USER_SUBMITS_MESSAGE') {
        setExpressionBlend({
          primary: 'thinking',
          secondary: 'curious',
          secondaryWeight: 0.28,
          intensity: 0.86,
          deliveryTone: 'thoughtful',
        });
      } else if (event === 'USER_INTERRUPTS' || event === 'REQUEST_FAILURE' || event === 'RECOVER_IDLE') {
        setExpressionBlend(DEFAULT_IDLE_BLEND);
      } else if (event === 'AI_FINISHES_RESPONSE') {
        // Let the active emotional expression linger gracefully for ~1.6s before relaxing back
        expressionSettleRef.current = setTimeout(() => {
          setExpressionBlend(DEFAULT_IDLE_BLEND);
        }, 1600);
      } else if (event === 'AI_UNDERSTOOD') {
        settleTimerRef.current = setTimeout(() => {
          dispatch({ type: 'SETTLE_IDLE' });
        }, 680);
      }
    },
    [clearExpressionSettle, clearSettleTimer]
  );

  const triggerAcknowledgment = useCallback(() => {
    if (controller.state !== 'idle') return;
    clearSettleTimer();
    dispatch({ type: 'CLICK_ACKNOWLEDGE' });
    setExpressionBlend({
      primary: 'happy',
      secondary: 'curious',
      secondaryWeight: 0.25,
      intensity: 0.9,
      deliveryTone: 'warm',
    });
    settleTimerRef.current = setTimeout(() => {
      dispatch({ type: 'SETTLE_IDLE' });
      setExpressionBlend(DEFAULT_IDLE_BLEND);
    }, 680);
  }, [clearSettleTimer, controller.state]);

  const clearError = useCallback(() => {
    dispatch({ type: 'TRANSITION', event: 'RECOVER_IDLE' });
  }, []);

  const config = getCommunicationStateConfig(controller.state);

  return {
    faceState: controller.state,
    interactionState: controller.state,
    expressionBlend,
    setExpressionBlend,
    acknowledgmentNonce: controller.acknowledgmentNonce,
    statusLabel: config.label,
    errorMessage: controller.errorMessage,
    sendEvent,
    triggerAcknowledgment,
    clearError,
  };
}
