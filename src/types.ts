export type FaceState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'happy'
  | 'curious'
  | 'confused'
  | 'surprised'
  | 'concerned'
  | 'sleeping';

export type Theme = 'light' | 'dark';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  expression?: FaceState;
  toolCalls?: any[];
}

export type PermissionLevel = 'read-only' | 'reversible' | 'sensitive' | 'irreversible';

export interface AgentTask {
  id: string;
  request: string;
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
  steps: string[];
  toolCalls: any[];
  result?: string;
  timestamp: number;
  permissionLevel: PermissionLevel;
}

export interface IntelligenceEvent {
  id: string;
  title: string;
  description: string;
  category: 'insight' | 'memory' | 'integration' | 'alert' | 'suggestion' | 'task';
  position: 'upper-left' | 'upper-right' | 'lower-left' | 'lower-right';
  timestamp: number;
  isImportant?: boolean;
  read?: boolean;
  actionLabel?: string;
}

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  goals: string[];
  projects: string[];
  language: string;
  avatarUrl?: string;
}

export interface MemoryItem {
  id: string;
  category: string;
  fact: string;
  timestamp: number;
}

export interface ConnectedTool {
  id: string;
  name: string;
  description: string;
  connected: boolean;
  permission: PermissionLevel;
}

export interface Settings {
  voiceSpeed: number;
  autoListen: boolean;
  sleepTimeout: number;
  selectedVoiceURI: string;
  soundEffects: boolean;
  notificationsEnabled: boolean;
  privacyMode: boolean;
}
