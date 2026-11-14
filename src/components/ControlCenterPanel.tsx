import React, { useState } from 'react';
import {
  X,
  User,
  History,
  Brain,
  Volume2,
  Cpu,
  Shield,
  Sun,
  Moon,
  Settings as SettingsIcon,
  Check,
  Plus,
  Trash2,
  ListTodo,
  Play,
  Clock,
  AlertCircle,
} from 'lucide-react';
import {
  UserProfile,
  MemoryItem,
  ConnectedTool,
  Settings,
  IntelligenceEvent,
  Theme,
  AgentTask,
} from '../types';

interface ControlCenterPanelProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  memoryItems: MemoryItem[];
  onAddMemory: (fact: string) => void;
  onDeleteMemory: (id: string) => void;
  connectedTools: ConnectedTool[];
  onToggleTool: (id: string) => void;
  settings: Settings;
  onUpdateSettings: (settings: Partial<Settings>) => void;
  intelligenceHistory: IntelligenceEvent[];
  onClearHistory: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  agentTasks: AgentTask[];
}

type TabType =
  | 'profile'
  | 'tasks'
  | 'integrations'
  | 'memory'
  | 'history'
  | 'voice'
  | 'privacy'
  | 'appearance'
  | 'general';

export const ControlCenterPanel: React.FC<ControlCenterPanelProps> = ({
  isOpen,
  onClose,
  userProfile,
  onUpdateProfile,
  memoryItems,
  onAddMemory,
  onDeleteMemory,
  connectedTools,
  onToggleTool,
  settings,
  onUpdateSettings,
  intelligenceHistory,
  onClearHistory,
  theme,
  onToggleTheme,
  agentTasks,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('profile');
  const [newFact, setNewFact] = useState('');
  const [nameInput, setNameInput] = useState(userProfile.name);
  const [emailInput, setEmailInput] = useState(userProfile.email);
  const [roleInput, setRoleInput] = useState(userProfile.role);

  if (!isOpen) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({ ...userProfile, name: nameInput, email: emailInput, role: roleInput });
  };

  const handleAddMemorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    onAddMemory(newFact.trim());
    setNewFact('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:justify-end bg-zinc-950/40 backdrop-blur-xs p-0 sm:p-4 transition-opacity">
      <div className="w-full sm:max-w-2xl h-full sm:h-[720px] bg-white dark:bg-zinc-900 border-0 sm:border border-zinc-200 dark:border-zinc-800 rounded-none sm:rounded-3xl shadow-2xl flex flex-col sm:flex-row overflow-hidden animate-in slide-in-from-bottom sm:slide-in-from-right duration-300">
        {/* Navigation Sidebar */}
        <div className="w-full sm:w-60 bg-zinc-50 dark:bg-zinc-950/50 border-b sm:border-b-0 sm:border-r border-zinc-200/80 dark:border-zinc-800/80 p-4 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto shrink-0">
          <div className="hidden sm:flex items-center justify-between pb-3 mb-2 border-b border-zinc-200 dark:border-zinc-800">
            <span className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
              Agent Control Center
            </span>
          </div>

          {[
            { id: 'profile', label: 'User Profile', icon: User },
            { id: 'tasks', label: 'Active Tasks', icon: ListTodo },
            { id: 'integrations', label: 'Integration Center', icon: Cpu },
            { id: 'memory', label: 'Agent Memory', icon: Brain },
            { id: 'history', label: 'Intelligence Stream', icon: History },
            { id: 'voice', label: 'Voice & Audio', icon: Volume2 },
            { id: 'privacy', label: 'Privacy & Safety', icon: Shield },
            { id: 'appearance', label: 'Appearance', icon: theme === 'dark' ? Moon : Sun },
            { id: 'general', label: 'General', icon: SettingsIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Area */}
        <div className="flex-1 flex flex-col h-full bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="flex items-center justify-between p-4 sm:p-6 border-b border-zinc-100 dark:border-zinc-800">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 capitalize">
              {activeTab === 'tasks' ? 'Agent Tasks & Orchestration' : activeTab === 'integrations' ? 'Integration Center' : `${activeTab} Settings`}
            </h3>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {activeTab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4 max-w-md">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Display Name</label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900/20"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Email Address</label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900/20"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Professional Role</label>
                  <input
                    type="text"
                    value={roleInput}
                    onChange={(e) => setRoleInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900/20"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                >
                  Save Profile
                </button>
              </form>
            )}

            {activeTab === 'tasks' && (
              <div className="space-y-4">
                <span className="text-xs font-medium text-zinc-500">Active & Recent Agent Execution Tasks</span>
                {agentTasks.length === 0 ? (
                  <div className="text-center py-12 text-zinc-400 text-sm">No agent tasks executed yet. Start talking to FACE AI to initiate workflows.</div>
                ) : (
                  <div className="space-y-3">
                    {agentTasks.map((t) => (
                      <div
                        key={t.id}
                        className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">{t.request}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                            t.status === 'completed' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400' :
                            t.status === 'running' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-400 animate-pulse' :
                            'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}>
                            {t.status}
                          </span>
                        </div>
                        {t.toolCalls && t.toolCalls.length > 0 && (
                          <div className="text-[11px] text-zinc-500 font-mono bg-white dark:bg-zinc-900 p-2 rounded-xl border border-zinc-200/60 dark:border-zinc-800">
                            Tools invoked: {t.toolCalls.map((tc: any) => tc.tool).join(', ')}
                          </div>
                        )}
                        {t.result && (
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-2">
                            {t.result}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'integrations' && (
              <div className="space-y-3">
                <span className="text-xs font-medium text-zinc-500">Modular Tool Integrations & Permission Levels</span>
                {connectedTools.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex items-center justify-between p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/30"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{tool.name}</h4>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 uppercase">
                          {tool.permission}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500">{tool.description}</p>
                    </div>
                    <button
                      onClick={() => onToggleTool(tool.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                        tool.connected
                          ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {tool.connected ? 'Connected' : 'Connect'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'memory' && (
              <div className="space-y-4">
                <form onSubmit={handleAddMemorySubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    placeholder="Add a verified fact for the Agent memory..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </button>
                </form>

                <div className="space-y-2 pt-2">
                  {memoryItems.map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/30 text-xs"
                    >
                      <span className="text-zinc-800 dark:text-zinc-200">{mem.fact}</span>
                      <button
                        onClick={() => onDeleteMemory(mem.id)}
                        className="text-zinc-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Intelligence Event Stream</span>
                  <button
                    onClick={onClearHistory}
                    disabled={intelligenceHistory.length === 0}
                    className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                  >
                    Clear History
                  </button>
                </div>
                {intelligenceHistory.length === 0 ? (
                  <div className="text-center py-12 text-zinc-400 text-sm">No intelligence events recorded yet.</div>
                ) : (
                  <div className="space-y-3">
                    {intelligenceHistory.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">{ev.title}</span>
                          <span className="text-[10px] text-zinc-400 font-mono">
                            {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">{ev.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'voice' && (
              <div className="space-y-6 max-w-md">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex justify-between">
                    <span>Speech Speed</span>
                    <span className="font-mono text-zinc-500">{settings.voiceSpeed}x</span>
                  </label>
                  <input
                    type="range"
                    min="0.75"
                    max="1.5"
                    step="0.05"
                    value={settings.voiceSpeed}
                    onChange={(e) => onUpdateSettings({ voiceSpeed: parseFloat(e.target.value) })}
                    className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Auto-Listen Mode</div>
                    <div className="text-[11px] text-zinc-400">Keep listening continuously after assistant speaks.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoListen}
                    onChange={(e) => onUpdateSettings({ autoListen: e.target.checked })}
                    className="w-4 h-4 rounded border-zinc-300 text-zinc-900 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {activeTab === 'privacy' && (
              <div className="space-y-6 max-w-md">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Strict Privacy Mode</div>
                    <div className="text-[11px] text-zinc-400">Do not persist conversation logs locally or cloud.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.privacyMode}
                    onChange={(e) => onUpdateSettings({ privacyMode: e.target.checked })}
                    className="w-4 h-4 rounded border-zinc-300 text-zinc-900 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="space-y-6 max-w-md">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Visual Theme</div>
                    <div className="text-[11px] text-zinc-400">Currently active: {theme} mode</div>
                  </div>
                  <button
                    onClick={onToggleTheme}
                    className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium flex items-center gap-2"
                  >
                    {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    Switch to {theme === 'dark' ? 'Light' : 'Dark'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'general' && (
              <div className="space-y-6 max-w-md">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Sound Effects</div>
                    <div className="text-[11px] text-zinc-400">Play subtle ambient audio cues.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.soundEffects}
                    onChange={(e) => onUpdateSettings({ soundEffects: e.target.checked })}
                    className="w-4 h-4 rounded border-zinc-300 text-zinc-900 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
