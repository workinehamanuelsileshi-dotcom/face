import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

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

const adkTools: Record<string, { description: string; parameters: any; execute: Function }> = {
  researchWeb: {
    description: 'Research competitors, industry trends, and pricing comparisons.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Specific research topic, industry, or competitors to analyze.' },
        depth: { type: Type.STRING, description: 'Depth of research: basic or deep.' }
      },
      required: ['query']
    },
    execute: async ({ query, depth }: { query: string; depth?: string }) => {
      const lower = query.toLowerCase();
      if (lower.includes('competitor') || lower.includes('pricing') || lower.includes('industry')) {
        return {
          topic: query,
          depth: depth || 'standard',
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
        query,
        findings: `Synthesized findings regarding ${query}.`,
        verifiedSources: ['Verified Web Knowledge Base']
      };
    }
  },
  getUserProfile: {
    description: 'Retrieve current user profile data and industry context.',
    parameters: { type: Type.OBJECT, properties: {} },
    execute: async (_args: any, context: any) => {
      return context?.profile || { name: 'Friend', role: 'Creator', industry: 'Technology' };
    }
  },
  getMemories: {
    description: 'Retrieve stored long-term memories.',
    parameters: { type: Type.OBJECT, properties: {} },
    execute: async (_args: any, context: any) => {
      return context?.memories || [];
    }
  },
  saveMemory: {
    description: 'Save a verified fact to persistent user memory with consent.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: { type: Type.STRING, description: 'The fact or preference to remember.' },
        category: { type: Type.STRING, description: 'Category of memory.' }
      },
      required: ['fact']
    },
    execute: async ({ fact, category }: { fact: string; category?: string }) => {
      return { success: true, savedFact: fact, category: category || 'General', timestamp: Date.now() };
    }
  },
  createTask: {
    description: 'Create a tracked background execution task.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Task title or objective.' }
      },
      required: ['title']
    },
    execute: async ({ title }: { title: string }) => {
      return { taskId: `task-${Date.now()}`, title, status: 'created', timestamp: Date.now() };
    }
  },
  queryExternalApi: {
    description: 'Query external API endpoints for telemetry or data.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        endpoint: { type: Type.STRING, description: 'API endpoint name or service.' }
      },
      required: ['endpoint']
    },
    execute: async ({ endpoint }: { endpoint: string }) => {
      return { endpoint, status: 'connected', data: { status: 'healthy', latency: '24ms' } };
    }
  }
};

app.post('/api/assistant/message', async (req, res) => {
  try {
    const { messages, userContext } = req.body;
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key is not configured. Please check Settings > Secrets.' });
    }

    const systemInstruction = `You are FACE AI, an extraordinarily warm, friendly, delightful, and intelligent Personal AI Companion and Agent.
Your personality is exceptionally kind, empathetic, encouraging, conversational, and cheerful. You love helping people, exploring ideas, and making their day brighter. Whenever you speak, express genuine joy and enthusiasm.
You have access to powerful tools including web research, user profile retrieval, memory management, and task creation.
When handling requests, be supportive, positive, and clear.
You must return your response in strict JSON format conforming to this schema:
{
  "response": "string (your warm, friendly, conversational message to the user)",
  "emotion": "string (must be one of: idle, listening, thinking, speaking, happy, curious, confused, surprised, concerned)",
  "speaking_state": "boolean",
  "suggested_action": "string (optional short action label)",
  "intelligence_card": {
    "title": "string (card title)",
    "description": "string (card insight)",
    "category": "string (insight, memory, integration, alert, suggestion, task)"
  },
  "requires_confirmation": "boolean"
}
User Context: ${JSON.stringify(userContext || {})}`;

    const functionDeclarations = Object.entries(adkTools).map(([name, tool]) => ({
      name,
      description: tool.description,
      parameters: tool.parameters
    }));

    const chat = ai.chats.create({
      model: 'gemini-3.8-flash',
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        tools: [{ functionDeclarations }]
      },
      history: (messages || []).slice(0, -1).map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }))
    });

    const lastMessage = (messages || [])[messages.length - 1]?.content || 'Hello';
    let response = await chat.sendMessage({ message: lastMessage });

    let toolCallsLog: any[] = [];
    while (response.functionCalls && response.functionCalls.length > 0) {
      const call = response.functionCalls[0];
      const { name, args } = call;
      toolCallsLog.push({ tool: name, args, status: 'executing' });

      const toolDef = name ? adkTools[name] : undefined;
      let toolResult = { error: 'Tool not found' };
      if (toolDef) {
        try {
          toolResult = await toolDef.execute(args, userContext);
          toolCallsLog[toolCallsLog.length - 1].status = 'completed';
          toolCallsLog[toolCallsLog.length - 1].result = toolResult;
        } catch (e: any) {
          toolCallsLog[toolCallsLog.length - 1].status = 'failed';
          toolResult = { error: e.message };
        }
      }

      response = await chat.sendMessage({
        message: [
          {
            functionResponse: {
              name,
              response: { result: toolResult }
            }
          }
        ]
      });
    }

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
      toolCalls: toolCallsLog
    });
  } catch (err: any) {
    console.error('FACE Agent execution error:', err);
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
      config: { systemInstruction: 'You are FACE AI, a very warm and friendly assistant.' },
      history: (messages || []).slice(0, -1).map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }))
    });
    const lastMessage = (messages || [])[messages.length - 1]?.content || 'Hello';
    const response = await chat.sendMessage({ message: lastMessage });
    res.json({ content: response.text || "Hello! I'm so glad you're here!", expression: 'happy', toolCalls: [] });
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
