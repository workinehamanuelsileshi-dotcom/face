import { CommunicationState } from '../types';

export interface CommunicationStateConfig {
  id: CommunicationState;
  label: string;
  allowCursorTracking: boolean;
  followIntensity: number;
  headFollowScale: number;
  transitionMs: number;
  maxRangeScale: number;
  fixedOffsetX: number;
  fixedOffsetY: number;
  blinkIntervalRange: [number, number];
}

export const COMMUNICATION_STATE_CONFIGS: Record<
  CommunicationState,
  CommunicationStateConfig
> = {
  idle: {
    id: 'idle',
    label: '',
    allowCursorTracking: true,
    followIntensity: 0.72,
    headFollowScale: 0.24,
    transitionMs: 140,
    maxRangeScale: 0.85,
    fixedOffsetX: 0,
    fixedOffsetY: 0,
    blinkIntervalRange: [2900, 5800],
  },
  listening: {
    id: 'listening',
    label: 'Listening',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.16,
    transitionMs: 160,
    maxRangeScale: 0.65,
    fixedOffsetX: 0,
    fixedOffsetY: -0.8,
    blinkIntervalRange: [3000, 5600],
  },
  thinking: {
    id: 'thinking',
    label: 'Thinking',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.22,
    transitionMs: 360,
    maxRangeScale: 0.82,
    fixedOffsetX: 0,
    fixedOffsetY: 0,
    blinkIntervalRange: [2500, 5000],
  },
  understanding: {
    id: 'understanding',
    label: 'Understanding',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.2,
    transitionMs: 180,
    maxRangeScale: 0.72,
    fixedOffsetX: 0,
    fixedOffsetY: 0.5,
    blinkIntervalRange: [2400, 4800],
  },
  speaking: {
    id: 'speaking',
    label: 'Speaking',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.16,
    transitionMs: 220,
    maxRangeScale: 0.65,
    fixedOffsetX: 0,
    fixedOffsetY: 0,
    blinkIntervalRange: [2400, 4800],
  },
};

export function getCommunicationStateConfig(
  state: CommunicationState
): CommunicationStateConfig {
  return COMMUNICATION_STATE_CONFIGS[state] || COMMUNICATION_STATE_CONFIGS.idle;
}
