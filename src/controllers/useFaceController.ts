import { useCallback, useEffect, useReducer, useRef } from 'react';
import { CommunicationState, InteractionEventType } from '../types';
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

  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSettleTimer, [clearSettleTimer]);

  const sendEvent = useCallback(
    (event: InteractionEventType, _emotion?: unknown, errorMessage?: string) => {
      clearSettleTimer();
      dispatch({ type: 'TRANSITION', event, errorMessage });

      if (event === 'AI_UNDERSTOOD') {
        settleTimerRef.current = setTimeout(() => {
          dispatch({ type: 'SETTLE_IDLE' });
        }, 680);
      }
    },
    [clearSettleTimer]
  );

  const triggerAcknowledgment = useCallback(() => {
    if (controller.state !== 'idle') return;
    clearSettleTimer();
    dispatch({ type: 'CLICK_ACKNOWLEDGE' });
    settleTimerRef.current = setTimeout(() => {
      dispatch({ type: 'SETTLE_IDLE' });
    }, 680);
  }, [clearSettleTimer, controller.state]);

  const clearError = useCallback(() => {
    dispatch({ type: 'TRANSITION', event: 'RECOVER_IDLE' });
  }, []);

  const config = getCommunicationStateConfig(controller.state);

  return {
    faceState: controller.state,
    interactionState: controller.state,
    acknowledgmentNonce: controller.acknowledgmentNonce,
    statusLabel: config.label,
    errorMessage: controller.errorMessage,
    sendEvent,
    triggerAcknowledgment,
    clearError,
  };
}
