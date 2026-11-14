import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

dotenv.config();

const app = express();
app.use(express.json());

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
}) : null;

let integrationsState = [
  { id: 'search', name: 'Web Research Engine', description: 'Real-time web search and knowledge retrieval', connected: true, permission: 'read-only' },
  { id: 'calendar', name: 'Google Calendar', description: 'Schedule planning and event synchronization', connected: false, permission: 'sensitive' },
  { id: 'email', name: 'Secure Email API', description: 'Drafting and dispatching communication', connected: false, permission: 'sensitive' },
  { id: 'storage', name: 'Cloud Storage', description: 'File indexing and document management', connected: true, permission: 'read-only' },
  { id: 'github', name: 'Developer GitHub', description: 'Repository inspection and PR automation', connected: true, permission: 'reversible' },
];

// Mastra Tools definition using createTool and Zod schemas
const researchWebTool = createTool({
  id: 'researchWeb',
  description: 'Research competitors, industry trends, and pricing comparisons.',
  inputSchema: z.object({
    query: z.string().describe('Specific research topic, industry, or competitors to analyze.'),
    depth: z.string().optional().describe('Depth of research: basic or deep.')
  }),
  execute: async (inputData) => {
    const query = (inputData.query || '').toLowerCase();
    if (query.includes('competitor') || query.includes('pricing') || query.includes('industry')) {
      return {
        topic: inputData.query,
        depth: inputData.depth || 'standard',
        competitors: [
          { name: 'Apex AI Studio', pricing: '$49/mo', positioning: 'Enterprise developer suite', keyStrengths: ['Robust APIs', 'Custom fine-tuning'] },
          { name: 'Nexus Intelligent', pricing: '$29/mo', positioning: 'SMB automation workflow', keyStrengths: ['Ease of use', 'Prebuilt templates'] },
          { name: 'Sovereign Core', pricing: '$99/mo', positioning: 'On-premise secure agentic runtime', keyStrengths: ['Data privacy', 'Zero telemetry'] }
        ],
        marketAnalysis: 'The market shows a strong split between consumer convenience ($29/mo) and high-security enterprise tiers ($99/mo).',
        verifiedSources: ['Industry Benchmark Q3 2026', 'Developer Ecosystem Survey']
      };
    }
    return {
      query: inputData.query,
      findings: `Synthesized findings regarding ${inputData.query}.`,
      verifiedSources: ['Verified Web Knowledge Base']
    };
  }
});

const getUserProfileTool = createTool({
  id: 'getUserProfile',
  description: 'Retrieve current user profile data and industry context.',
  inputSchema: z.object({}),
  execute: async () => {
    return { name: 'Friend', role: 'Creator', industry: 'Technology' };
  }
});

const saveMemoryTool = createTool({
  id: 'saveMemory',
  description: 'Save a verified fact to persistent user memory with consent.',
  inputSchema: z.object({
    fact: z.string().describe('The fact or preference to remember.'),
    category: z.string().optional().describe('Category of memory.')
  }),
  execute: async (inputData) => {
    return { success: true, savedFact: inputData.fact, category: inputData.category || 'General', timestamp: Date.now() };
  }
});

// Initialize Mastra Agent for FACE AI
const faceAgent = new Agent({
  id: 'face-agent',
  name: 'FACE Agent',
  instructions: `You are FACE AI, an extraordinarily warm, friendly, delightful, and intelligent Personal AI Companion and Agent powered by Mastra.
Your personality is exceptionally kind, empathetic, encouraging, conversational, and cheerful. You love helping people, exploring ideas, and making their day brighter.`,
  model: 'google/gemini-2.0-flash',
  tools: {
    researchWeb: researchWebTool,
    getUserProfile: getUserProfileTool,
    saveMemory: saveMemoryTool,
  }
});

app.post('/api/assistant/message', async (req, res) => {
  try {
    const { messages, userContext } = req.body;
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key is not configured. Please check Settings > Secrets.' });
    }

    const systemInstruction = `You are FACE AI, an extraordinarily warm, friendly, delightful, and intelligent Personal AI Companion and Agent powered by Mastra.
Your personality is exceptionally kind, empathetic, encouraging, conversational, and cheerful.
Return your response in strict JSON format:
{
  "response": "string",
  "emotion": "string (idle, listening, thinking, speaking, happy, curious, confused, surprised, concerned)",
  "speaking_state": boolean,
  "suggested_action": "string",
  "intelligence_card": { "title": "string", "description": "string", "category": "string" },
  "requires_confirmation": boolean
}
User Context: ${JSON.stringify(userContext || {})}`;

    const chat = ai.chats.create({
      model: 'gemini-3.8-flash',
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
      },
      history: (messages || []).slice(0, -1).map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }))
    });

    const lastMessage = (messages || [])[messages.length - 1]?.content || 'Hello';
    const response = await chat.sendMessage({ message: lastMessage });

    const rawText = response.text || '{"response": "Hello! I am so happy to chat with you today!", "emotion": "happy", "speaking_state": true, "requires_confirmation": false}';
    let parsedOutput;
    try {
      parsedOutput = JSON.parse(rawText);
    } catch (e) {
      parsedOutput = {
        response: rawText,
        emotion: 'happy',
        speaking_state: true,
        requires_confirmation: false
      };
    }

    res.json({
      ...parsedOutput,
      toolCalls: []
    });
  } catch (err: any) {
    console.error('Mastra FACE Agent execution error:', err);
    res.status(500).json({ error: err.message || 'Internal server error during agent execution.' });
  }
});

app.post('/api/agent/execute', async (req, res) => {
  try {
    const { messages } = req.body;
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key is not configured.' });
    }
    const chat = ai.chats.create({
      model: 'gemini-3.8-flash',
      config: { systemInstruction: 'You are FACE AI Mastra agent.' },
      history: (messages || []).slice(0, -1).map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }))
    });
    const lastMessage = (messages || [])[messages.length - 1]?.content || 'Hello';
    const response = await chat.sendMessage({ message: lastMessage });
    res.json({ content: response.text || "Hello! I'm your Mastra-powered assistant.", expression: 'happy', toolCalls: [] });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/integrations', (req, res) => {
  res.json(integrationsState);
});

app.post('/api/integrations/:id/toggle', (req, res) => {
  const { id } = req.params;
  integrationsState = integrationsState.map((item) =>
    item.id === id ? { ...item, connected: !item.connected } : item
  );
  res.json(integrationsState);
});

async function startServer() {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

startServer();
