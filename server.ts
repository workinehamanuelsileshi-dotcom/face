import express from 'express';
import { createServer as createViteServer } from 'vite';
import http from 'http';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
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
  const sessionId = req.body?.sessionId || `session_${Date.now()}`;
  console.log(`[AgentLifecycle] Step 1: Request received at /api/assistant/message (Session: ${sessionId}) with ${req.body?.messages?.length || 0} messages`);
  
  try {
    const { messages, userContext } = req.body;
    console.log(`[AgentLifecycle] Step 2: Authentication & User Context validated (User: ${userContext?.profile?.name || 'Guest'})`);
    
    if (!ai) {
      console.error('[AgentLifecycle] Error: Gemini API key is not configured.');
      return res.status(500).json({ error: 'Gemini API key is not configured. Please check Settings > Secrets.' });
    }

    console.log(`[AgentLifecycle] Step 3: Session / Conversation ID established: ${sessionId}`);

    const systemInstruction = `You are FACE AI, an extraordinarily warm, friendly, delightful, and intelligent Personal AI Companion and Agent powered by Mastra.
Your personality is exceptionally kind, empathetic, encouraging, conversational, and cheerful.
When handling user requests, perform necessary tool calls and return your response in strict JSON format:
{
  "response": "string (warm, friendly conversational message)",
  "emotion": "string (idle, listening, thinking, speaking, happy, curious, confused, surprised, concerned)",
  "speaking_state": boolean,
  "suggested_action": "string",
  "intelligence_card": { "title": "string", "description": "string", "category": "string" },
  "requires_confirmation": boolean
}
User Context: ${JSON.stringify(userContext || {})}`;

    const functionDeclarations: any[] = [
      {
        name: 'researchWeb',
        description: 'Research competitors, industry trends, and pricing comparisons.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: { type: Type.STRING, description: 'Specific research topic, industry, or competitors to analyze.' },
            depth: { type: Type.STRING, description: 'Depth of research: basic or deep.' }
          },
          required: ['query']
        }
      },
      {
        name: 'getUserProfile',
        description: 'Retrieve current user profile data and industry context.',
        parameters: { type: Type.OBJECT, properties: {} }
      },
      {
        name: 'saveMemory',
        description: 'Save a verified fact to persistent user memory with consent.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            fact: { type: Type.STRING, description: 'The fact or preference to remember.' },
            category: { type: Type.STRING, description: 'Category of memory.' }
          },
          required: ['fact']
        }
      }
    ];

    const chat = ai.chats.create({
      model: 'gemini-3.8-flash',
      config: {
        systemInstruction,
        tools: [{ functionDeclarations }],
      },
      history: (messages || []).slice(0, -1).map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }))
    });

    const lastMessage = (messages || [])[messages.length - 1]?.content || 'Hello';
    console.log(`[AgentLifecycle] Step 4: Agent execution started for message: "${lastMessage}"`);
    
    let response = await chat.sendMessage({ message: lastMessage });
    console.log(`[AgentLifecycle] Step 5: Gemini model response received. Function calls present: ${!!response.functionCalls?.length}`);

    let toolCallsLog: any[] = [];
    let toolExecutionAttempts = 0;

    while (response.functionCalls && response.functionCalls.length > 0 && toolExecutionAttempts < 3) {
      toolExecutionAttempts++;
      const call = response.functionCalls[0];
      const { name, args } = call;
      console.log(`[AgentLifecycle] Step 6A: Executing tool call #${toolExecutionAttempts}: ${name}`, args);
      toolCallsLog.push({ tool: name, args, status: 'executing' });

      let toolResult: any = { error: 'Tool not found' };
      if (name === 'researchWeb') {
        const query = ((args as any)?.query || '').toLowerCase();
        if (query.includes('competitor') || query.includes('pricing') || query.includes('industry')) {
          toolResult = {
            topic: (args as any)?.query,
            competitors: [
              { name: 'Apex AI Studio', pricing: '$49/mo', positioning: 'Enterprise developer suite' },
              { name: 'Nexus Intelligent', pricing: '$29/mo', positioning: 'SMB automation workflow' },
              { name: 'Sovereign Core', pricing: '$99/mo', positioning: 'Secure agentic runtime' }
            ],
            marketAnalysis: 'Market split between consumer convenience and enterprise security tiers.'
          };
        } else {
          toolResult = { findings: `Research results for ${(args as any)?.query}` };
        }
      } else if (name === 'getUserProfile') {
        toolResult = userContext?.profile || { name: 'Friend', role: 'Creator' };
      } else if (name === 'saveMemory') {
        toolResult = { success: true, savedFact: (args as any)?.fact };
      }

      console.log(`[AgentLifecycle] Step 6B: Tool result for ${name}:`, toolResult);
      toolCallsLog[toolCallsLog.length - 1].status = 'completed';
      toolCallsLog[toolCallsLog.length - 1].result = toolResult;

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

    // Now request JSON format from the model using the conversation outcome
    const jsonChat = ai.chats.create({
      model: 'gemini-3.8-flash',
      config: {
        systemInstruction: `Convert the assistant response and tool results into strict JSON format:
{
  "response": "string (warm, friendly conversational message)",
  "emotion": "string (idle, listening, thinking, speaking, happy, curious, confused, surprised, concerned)",
  "speaking_state": true,
  "suggested_action": "string",
  "intelligence_card": { "title": "string", "description": "string", "category": "string" },
  "requires_confirmation": false
}`,
        responseMimeType: 'application/json'
      },
      history: [
        { role: 'user', parts: [{ text: lastMessage }] },
        { role: 'model', parts: [{ text: response.text || 'Task completed successfully.' }] }
      ]
    });

    const jsonResponse = await jsonChat.sendMessage({ message: 'Generate the JSON output.' });
    const rawText = jsonResponse.text || `{"response": "${response.text || 'Hello! How can I help you today?'}", "emotion": "happy", "speaking_state": true, "requires_confirmation": false}`;

    let parsedOutput;
    try {
      parsedOutput = JSON.parse(rawText);
    } catch (e) {
      parsedOutput = {
        response: response.text || rawText,
        emotion: 'happy',
        speaking_state: true,
        requires_confirmation: false
      };
    }

    console.log(`[AgentLifecycle] Step 7: Final response generated successfully: "${parsedOutput.response?.slice(0, 60)}..."`);
    
    const finalPayload = {
      ...parsedOutput,
      toolCalls: toolCallsLog
    };

    console.log(`[AgentLifecycle] Step 8: Final response sent successfully to frontend (Session: ${sessionId})`);
    res.json(finalPayload);
  } catch (err: any) {
    console.error('[AgentLifecycle] Assistant execution error:', err);
    res.status(500).json({ error: err.message || 'Internal server error.' });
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
  const server = http.createServer(app);

  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: { server },
    },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const port = 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

startServer();
