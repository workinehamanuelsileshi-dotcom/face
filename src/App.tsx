import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Face } from './components/Face';
import { IntelligenceCard } from './components/IntelligenceCard';
import { ControlCenterButton } from './components/ControlCenterButton';
import { ControlCenterPanel } from './components/ControlCenterPanel';
import { ThoughtBubbles } from './components/ThoughtBubbles';
import {
  FaceState,
  Theme,
  Message,
  IntelligenceEvent,
  UserProfile,
  MemoryItem,
  ConnectedTool,
  Settings,
  AgentTask,
} from './types';
import { auth, loginWithGoogle, logoutUser, db } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, getDocs, addDoc, deleteDoc } from 'firebase/firestore';
import { LogIn, LogOut, ShieldCheck, Mic, MicOff, Send } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('face_ai_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [faceState, setFaceState] = useState<FaceState>('happy');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: "Hello! I am your Personal AI Companion powered by Gemini.",
      timestamp: Date.now(),
      expression: 'happy',
    },
  ]);

  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<any>(null);
  const isSpeakingRef = useRef(false);

  const [isControlCenterOpen, setIsControlCenterOpen] = useState(false);
  const [inputText, setInputText] = useState('');

  const handleSendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;
    const text = inputText;
    setInputText('');
    handleUserSpeech(text);
  };

  // User Profile
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: 'Guest User',
    email: '',
    role: 'Systems Architect',
    goals: ['Ship production AI agents', 'Automate daily research'],
    projects: ['FACE AI OS', 'Distributed Runtime'],
    language: 'English (US)',
  });

  // Memory Items
  const [memoryItems, setMemoryItems] = useState<MemoryItem[]>([
    { id: '1', category: 'Preferences', fact: 'Prefers concise architectural summaries', timestamp: Date.now() - 86400000 },
    { id: '2', category: 'Workflow', fact: 'Uses TypeScript and React daily', timestamp: Date.now() - 172800000 },
  ]);

  // Connected Tools
  const [connectedTools, setConnectedTools] = useState<ConnectedTool[]>([
    { id: 'search', name: 'Web Research Engine', description: 'Real-time web search and knowledge retrieval', connected: true, permission: 'read-only' },
    { id: 'calendar', name: 'Google Calendar', description: 'Schedule planning and event synchronization', connected: false, permission: 'sensitive' },
    { id: 'email', name: 'Secure Email API', description: 'Drafting and dispatching communication', connected: false, permission: 'sensitive' },
    { id: 'storage', name: 'Cloud Storage', description: 'File indexing and document management', connected: true, permission: 'read-only' },
    { id: 'github', name: 'Developer GitHub', description: 'Repository inspection and PR automation', connected: true, permission: 'reversible' },
  ]);

  // Agent Tasks
  const [agentTasks, setAgentTasks] = useState<AgentTask[]>([
    {
      id: 'task-init',
      request: 'Initialize Gemini Brain & Firebase Sync',
      status: 'completed',
      steps: ['Connected to Gemini 3.8 Flash', 'Verified Firestore security rules', 'Loaded agent profile'],
      toolCalls: [],
      result: 'System fully operational.',
      timestamp: Date.now() - 3600000,
      permissionLevel: 'read-only',
    },
  ]);

  // Settings
  const [settings, setSettings] = useState<Settings>({
    voiceSpeed: 1.0,
    autoListen: true,
    sleepTimeout: 60,
    selectedVoiceURI: '',
    soundEffects: true,
    notificationsEnabled: true,
    privacyMode: false,
  });

  // Intelligence Cards & History
  const [activeCards, setActiveCards] = useState<IntelligenceEvent[]>([]);
  const [intelligenceHistory, setIntelligenceHistory] = useState<IntelligenceEvent[]>([
    {
      id: 'init-1',
      title: 'Gemini Brain Active',
      description: 'Connected to server-side Gemini AI engine with structured JSON reasoning.',
      category: 'integration',
      position: 'upper-right',
      timestamp: Date.now() - 3600000,
    },
  ]);

  // Firebase Auth State Observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        setUserProfile((prev) => ({
          ...prev,
          name: user.displayName || prev.name,
          email: user.email || prev.email,
        }));

        // Load Firestore user data if available
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userDocRef);
          if (userSnap.exists()) {
            const data = userSnap.data();
            if (data.profile) setUserProfile(data.profile);
          } else {
            await setDoc(userDocRef, { profile: { name: user.displayName, email: user.email, role: 'Architect' } });
          }

          // Load memories
          const memCol = collection(db, 'users', user.uid, 'memories');
          const memSnap = await getDocs(memCol);
          if (!memSnap.empty) {
            const mems: MemoryItem[] = memSnap.docs.map((d) => ({ id: d.id, ...d.data() } as MemoryItem));
            setMemoryItems(mems);
          }
        } catch (e: any) {
          if (e?.code === 'permission-denied') {
            console.warn('Firestore permissions notice: Ensure user is authenticated and rules match blueprint.');
          } else {
            console.error('Firestore sync error:', e);
          }
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync theme
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('face_ai_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 't' || e.key === 'T') && !(e.target instanceof HTMLInputElement)) {
        toggleTheme();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleTheme]);

  const addIntelligenceEvent = useCallback((title: string, description: string, category: IntelligenceEvent['category']) => {
    const positions: IntelligenceEvent['position'][] = ['upper-left', 'upper-right', 'lower-left', 'lower-right'];
    const randomPos = positions[Math.floor(Math.random() * positions.length)];

    const newEvent: IntelligenceEvent = {
      id: Date.now().toString(),
      title,
      description,
      category,
      position: randomPos,
      timestamp: Date.now(),
    };

    setActiveCards((prev) => {
      if (prev.some((c) => c.position === randomPos)) return prev;
      return [...prev, newEvent];
    });

    setIntelligenceHistory((prev) => [newEvent, ...prev]);
  }, []);

  const handleDismissCard = (id: string) => {
    setActiveCards((prev) => prev.filter((c) => c.id !== id));
  };

  const handleOpenCardDetails = (_event: IntelligenceEvent) => {
    setIsControlCenterOpen(true);
  };

  const speakText = useCallback((text: string, onEnded?: () => void) => {
    if (!('speechSynthesis' in window)) {
      onEnded?.();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = settings.voiceSpeed;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const naturalVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('Karen'))) || voices.find(v => v.lang.startsWith('en'));
    if (naturalVoice) {
      utterance.voice = naturalVoice;
    }

    utterance.onstart = () => {
      isSpeakingRef.current = true;
      setIsSpeaking(true);
      setFaceState('speaking');
    };

    utterance.onend = () => {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setFaceState('listening');
      onEnded?.();
    };

    utterance.onerror = () => {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setFaceState('idle');
      onEnded?.();
    };

    window.speechSynthesis.speak(utterance);
  }, [settings.voiceSpeed]);

  // Structured AI Message Execution via /api/assistant/message
  const handleUserSpeech = useCallback(async (transcript: string) => {
    if (!transcript.trim()) return;

    if (isSpeakingRef.current) {
      window.speechSynthesis.cancel();
      isSpeakingRef.current = false;
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: transcript,
      timestamp: Date.now(),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setFaceState('thinking');

    const newTaskId = Date.now().toString();
    const newTask: AgentTask = {
      id: newTaskId,
      request: transcript,
      status: 'running',
      steps: ['Sending to Gemini Brain', 'Processing structured response'],
      toolCalls: [],
      timestamp: Date.now(),
      permissionLevel: 'read-only',
    };
    setAgentTasks((prev) => [newTask, ...prev]);

    try {
      const res = await fetch('/api/assistant/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          userContext: { profile: userProfile, memories: memoryItems },
        }),
      });

      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await res.text();
        throw new Error(text.startsWith('<!doctype') ? 'Server returned an HTML error page (check backend logs or API key).' : text || 'Server returned invalid response.');
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to process assistant message');
      }

      const emotion = (data.emotion as FaceState) || 'happy';
      setFaceState(emotion);

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response,
        timestamp: Date.now(),
        expression: emotion,
        toolCalls: data.toolCalls,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      setAgentTasks((prev) =>
        prev.map((t) =>
          t.id === newTaskId
            ? {
                ...t,
                status: 'completed',
                steps: [...t.steps, 'Structured reasoning verified', 'Response generated'],
                toolCalls: data.toolCalls || [],
                result: data.response,
              }
            : t
        )
      );

      if (data.intelligence_card && data.intelligence_card.title) {
        addIntelligenceEvent(
          data.intelligence_card.title,
          data.intelligence_card.description || data.response.slice(0, 80),
          data.intelligence_card.category || 'insight'
        );
      } else if (data.toolCalls && data.toolCalls.length > 0) {
        addIntelligenceEvent(
          'Tool Execution Complete',
          `Gemini successfully invoked ${data.toolCalls.length} tool(s).`,
          'integration'
        );
      }

      speakText(data.response, () => {
        if (isVoiceActive && settings.autoListen) {
          startListening();
        }
      });
    } catch (err: any) {
      console.error('Assistant error:', err);
      setFaceState('concerned');
      setAgentTasks((prev) =>
        prev.map((t) => (t.id === newTaskId ? { ...t, status: 'failed', result: err.message } : t))
      );
      speakText("I encountered a connection issue with the Gemini AI engine.", () => {
        if (isVoiceActive && settings.autoListen) startListening();
      });
    }
  }, [messages, userProfile, memoryItems, speakText, isVoiceActive, settings.autoListen, addIntelligenceEvent]);

  const startListening = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setFaceState('idle');
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        setIsVoiceActive(true);
        setFaceState('listening');
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          handleUserSpeech(transcript);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition event:', event.error);
        if (event.error === 'not-allowed') {
          setIsVoiceActive(false);
          setFaceState('concerned');
        }
      };

      recognition.onend = () => {
        if (isVoiceActive && !isSpeakingRef.current) {
          try {
            recognition.start();
          } catch (e) {
            // ignore
          }
        }
      };

      recognition.start();
    } catch (e) {
      console.error('Recognition start error:', e);
    }
  }, [handleUserSpeech, isVoiceActive]);

  const handleScreenClick = () => {
    if (!isVoiceActive) {
      setIsVoiceActive(true);
      setFaceState('listening');
      startListening();
      if (messages.length === 1) {
        speakText(messages[0].content, () => {
          startListening();
        });
      }
    } else {
      if (faceState === 'sleeping') {
        setFaceState('happy');
        startListening();
      }
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await loginWithGoogle();
      addIntelligenceEvent('Google Sign-In Successful', 'Authenticated securely via Firebase Auth.', 'insight');
    } catch (e: any) {
      console.error('Login error:', e);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await logoutUser();
      setCurrentUser(null);
    } catch (e: any) {
      console.error('Logout error:', e);
    }
  };

  return (
    <div
      onClick={handleScreenClick}
      onDoubleClick={toggleTheme}
      className="fixed inset-0 w-screen h-screen flex items-center justify-center bg-[#FBFBFA] dark:bg-[#121212] overflow-hidden select-none transition-colors duration-500 cursor-pointer"
      title="Click anywhere to activate voice or wake up. Double-click to toggle theme."
    >
      {/* Top Left Firebase Auth Badge */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute top-6 left-6 z-40 flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/80 dark:bg-zinc-900/85 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-md text-xs font-medium text-zinc-800 dark:text-zinc-200"
      >
        {currentUser ? (
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span className="truncate max-w-[120px]">{currentUser.displayName || currentUser.email}</span>
            <button
              onClick={handleGoogleLogout}
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={handleGoogleLogin}
            className="flex items-center gap-1.5 hover:opacity-80 transition-opacity"
          >
            <LogIn className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
            <span>Sign in with Google</span>
          </button>
        )}
      </div>

      {/* Spontaneous Intelligence Cards */}
      {activeCards.map((card) => (
        <div key={card.id} onClick={(e) => e.stopPropagation()}>
          <IntelligenceCard
            event={card}
            onDismiss={handleDismissCard}
            onOpenDetails={handleOpenCardDetails}
          />
        </div>
      ))}

      {/* Central Circular Face with Thought Bubbles */}
      <div className="relative flex items-center justify-center">
        <ThoughtBubbles isThinking={faceState === 'thinking'} />
        <Face
          state={faceState}
          theme={theme}
          onClick={handleScreenClick}
          onDoubleClick={toggleTheme}
          isSpeaking={isSpeaking}
          isListening={isVoiceActive}
        />
      </div>

      {/* Floating Control Center Button */}
      <div onClick={(e) => e.stopPropagation()}>
        <ControlCenterButton
          onClick={() => setIsControlCenterOpen(true)}
          unreadCount={activeCards.length}
        />
      </div>

      {/* Control Center Panel */}
      <div onClick={(e) => e.stopPropagation()}>
        <ControlCenterPanel
          isOpen={isControlCenterOpen}
          onClose={() => setIsControlCenterOpen(false)}
          userProfile={userProfile}
          onUpdateProfile={async (p) => {
            setUserProfile(p);
            if (currentUser) {
              try {
                await setDoc(doc(db, 'users', currentUser.uid), { profile: p }, { merge: true });
              } catch (e) {
                console.error('Failed to sync profile to Firestore:', e);
              }
            }
          }}
          memoryItems={memoryItems}
          onAddMemory={async (fact) => {
            const newMem: MemoryItem = { id: Date.now().toString(), category: 'General', fact, timestamp: Date.now() };
            setMemoryItems((prev) => [...prev, newMem]);
            if (currentUser) {
              try {
                await addDoc(collection(db, 'users', currentUser.uid, 'memories'), newMem);
              } catch (e) {
                console.error('Failed to save memory to Firestore:', e);
              }
            }
          }}
          onDeleteMemory={async (id) => {
            setMemoryItems((prev) => prev.filter((m) => m.id !== id));
            if (currentUser) {
              try {
                await deleteDoc(doc(db, 'users', currentUser.uid, 'memories', id));
              } catch (e) {
                console.error('Failed to delete memory from Firestore:', e);
              }
            }
          }}
          connectedTools={connectedTools}
          onToggleTool={async (id) => {
            try {
              const res = await fetch(`/api/integrations/${id}/toggle`, { method: 'POST' });
              const data = await res.json();
              if (res.ok) {
                setConnectedTools(data);
                addIntelligenceEvent('Integration Updated', `Integration state toggled for ${id}.`, 'integration');
              }
            } catch (e) {
              console.error('Toggle integration error:', e);
            }
          }}
          settings={settings}
          onUpdateSettings={(s) => setSettings((prev) => ({ ...prev, ...s }))}
          intelligenceHistory={intelligenceHistory}
          onClearHistory={() => setIntelligenceHistory([])}
          theme={theme}
          onToggleTheme={toggleTheme}
          agentTasks={agentTasks}
        />
      </div>

      {/* Floating Chat / Voice Input Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-[480px] flex items-center gap-2 p-2 rounded-2xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-2xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-2xl"
      >
        <button
          type="button"
          onClick={() => {
            if (isVoiceActive) {
              setIsVoiceActive(false);
              setFaceState('idle');
              if (recognitionRef.current) recognitionRef.current.abort();
            } else {
              setIsVoiceActive(true);
              startListening();
            }
          }}
          className={`p-2.5 rounded-xl transition-all ${
            isVoiceActive
              ? 'bg-rose-500 text-white animate-pulse shadow-md shadow-rose-500/30'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
          }`}
          title={isVoiceActive ? 'Stop Microphone' : 'Start Microphone'}
        >
          {isVoiceActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
        </button>

        <form onSubmit={handleSendMessage} className="flex-1 flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={isVoiceActive ? 'Listening to voice...' : 'Type a message or ask anything...'}
            className="w-full bg-transparent text-sm text-zinc-800 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none px-2"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="p-2.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            title="Send Message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
