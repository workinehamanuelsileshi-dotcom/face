import express from 'express';
import { createServer as createViteServer } from 'vite';
import http from 'http';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, GenerateContentResponse, ThinkingLevel } from '@google/genai';
import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

dotenv.config({ quiet: true });

const app = express();
app.use(express.json({ limit: '15mb' }));

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Dedicated v1beta client for Gemini 3.8 TTS speechMetadata / speechConfig support
const ttsAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const PRIMARY_CHAT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_CHAT_MODEL = 'gemini-3.5-flash-lite';
const CHAT_MODEL_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
];
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

let integrationsState = [
  { id: 'search', name: 'Web Research Engine', description: 'Real-time web search and knowledge retrieval via Gemini Grounding', connected: true, permission: 'read-only' },
  { id: 'calendar', name: 'Google Calendar', description: 'Schedule planning and event synchronization (requires Google OAuth)', connected: false, permission: 'sensitive' },
  { id: 'email', name: 'Gmail / Secure Email', description: 'Drafting and dispatching communication (requires Google OAuth)', connected: false, permission: 'sensitive' },
  { id: 'storage', name: 'Google Drive / Storage', description: 'File indexing and document management (requires Google OAuth)', connected: false, permission: 'read-only' },
  { id: 'tasks', name: 'Personal Task Manager', description: 'Create, track, and update actionable user tasks', connected: true, permission: 'reversible' },
];

// Per-user server-side task store (isolated by userId / sessionId)
interface ServerTask {
  id: string;
  title: string;
  notes?: string;
  status: 'pending' | 'running' | 'completed' | 'cancelled';
  dueDate?: string;
  createdAt: number;
  updatedAt: number;
}
const userTaskStore = new Map<string, ServerTask[]>();

function getUserTasks(userKey: string): ServerTask[] {
  if (!userTaskStore.has(userKey)) {
    userTaskStore.set(userKey, []);
  }
  return userTaskStore.get(userKey)!;
}

// Track temporary outages per model so multi-turn voice chat stays fast without failing repeatedly
const modelCooldownUntil = new Map<string, number>();

// Resilient Gemini call helper: retries transient 503 blips cleanly and falls back across healthy Gemini models
async function callWithResilience<T>(
  operationName: string,
  fn: (model: string, signal: AbortSignal) => Promise<T>,
  candidateModels: string[] = CHAT_MODEL_CHAIN,
  timeoutMs: number = 35000
): Promise<{ result: T; modelUsed: string }> {
  const now = Date.now();
  const activeModels = candidateModels.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const baseModels = activeModels.length > 0 ? activeModels : candidateModels;
  // Retry primary model once after a brief backoff on transient spikes before falling back
  const modelsToTry =
    baseModels.length > 0 ? [baseModels[0], ...baseModels] : candidateModels;
  let lastError: any;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const model = modelsToTry[attempt];
    const abortController = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        fn(model, abortController.signal),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            abortController.abort();
            reject(new Error(`Model ${model} timed out after ${Math.round(timeoutMs / 1000)}s`));
          }, timeoutMs);
        }),
      ]);
      modelCooldownUntil.delete(model);
      return { result, modelUsed: model };
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code;
      const msg = String(err?.message || '');
      const isTransient =
        status === 503 ||
        status === 429 ||
        status === 404 ||
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('timed out') ||
        msg.includes('aborted');

      if (isTransient && attempt > 0) {
        modelCooldownUntil.set(model, Date.now() + 12_000);
      }

      console.warn(
        `[GeminiResilience] ${operationName} failed on ${model} (attempt ${attempt + 1}/${modelsToTry.length}): ${msg.slice(0, 140)}`
      );

      if (attempt < modelsToTry.length - 1) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }
  throw lastError;
}

function sanitizePresentationPayload(
  raw: any,
  collectedSources: Array<{ title: string; url: string }>,
  groundingMode: 'live-search' | 'model-knowledge' | 'none',
  groundingNotice?: string
) {
  if (!raw || typeof raw !== 'object') return null;

  const mergedSources: Array<{ title: string; url: string; publisher?: string; publishedDate?: string }> = [];
  const seenUrls = new Set<string>();

  const addSource = (title: any, url: any, publisher?: any, publishedDate?: any) => {
    const cleanUrl = typeof url === 'string' ? url.trim() : '';
    if (!/^https?:\/\//i.test(cleanUrl) || seenUrls.has(cleanUrl)) return;
    seenUrls.add(cleanUrl);
    mergedSources.push({
      title: String(title || cleanUrl).trim().slice(0, 120),
      url: cleanUrl,
      ...(publisher ? { publisher: String(publisher).slice(0, 60) } : {}),
      ...(publishedDate ? { publishedDate: String(publishedDate).slice(0, 40) } : {}),
    });
  };

  for (const s of collectedSources) {
    addSource(s.title, s.url);
  }
  if (Array.isArray(raw.sources)) {
    for (const s of raw.sources) {
      if (s && typeof s === 'object') {
        addSource(s.title, s.url, s.publisher, s.publishedDate);
      }
    }
  }

  const normalizeVerification = (v: any): 'verified' | 'estimate' | 'unavailable' => {
    if (v === 'verified' && mergedSources.length > 0) return 'verified';
    if (v === 'unavailable') return 'unavailable';
    if (v === 'estimate') return 'estimate';
    return mergedSources.length > 0 ? 'verified' : 'estimate';
  };

  const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
  const cards = rawCards
    .filter((c: any) => c && (c.title || c.summary))
    .slice(0, 5)
    .map((c: any, idx: number) => ({
      id: String(c.id || `card_${idx + 1}`),
      title: String(c.title || `Finding ${idx + 1}`).slice(0, 90),
      subtitle: c.subtitle ? String(c.subtitle).slice(0, 90) : undefined,
      summary: String(c.summary || '').slice(0, 420),
      details: Array.isArray(c.details)
        ? c.details.slice(0, 5).map((d: any) => String(d).slice(0, 220))
        : undefined,
      kind: ['insight', 'statistics', 'comparison', 'timeline', 'diagram', 'map', 'conclusion', 'sources'].includes(c.kind)
        ? c.kind
        : 'insight',
      verification: normalizeVerification(c.verification),
      metrics: Array.isArray(c.metrics)
        ? c.metrics.slice(0, 4).map((m: any) => ({
            label: String(m.label || 'Metric').slice(0, 50),
            value: String(m.value ?? '—').slice(0, 40),
            unit: m.unit ? String(m.unit).slice(0, 20) : undefined,
            delta: m.delta ? String(m.delta).slice(0, 24) : undefined,
            status: normalizeVerification(m.status),
            sourceIndex: typeof m.sourceIndex === 'number' ? m.sourceIndex : undefined,
            note: m.note ? String(m.note).slice(0, 120) : undefined,
          }))
        : undefined,
      sourceIndices: Array.isArray(c.sourceIndices)
        ? c.sourceIndices.filter((n: any) => typeof n === 'number')
        : undefined,
      spatialSlot: ['left', 'right', 'top-left', 'top-right', 'bottom'].includes(c.spatialSlot)
        ? c.spatialSlot
        : undefined,
    }));

  const chart =
    raw.chart && typeof raw.chart === 'object' && Array.isArray(raw.chart.data) && raw.chart.data.length > 0
      ? {
          id: String(raw.chart.id || 'chart_main'),
          title: String(raw.chart.title || 'Data Overview').slice(0, 90),
          subtitle: raw.chart.subtitle ? String(raw.chart.subtitle).slice(0, 110) : undefined,
          kind: ['bar', 'line', 'comparison_bar'].includes(raw.chart.kind) ? raw.chart.kind : 'bar',
          yAxisLabel: raw.chart.yAxisLabel ? String(raw.chart.yAxisLabel).slice(0, 40) : undefined,
          takeaway: raw.chart.takeaway ? String(raw.chart.takeaway).slice(0, 220) : undefined,
          data: raw.chart.data
            .filter((pt: any) => pt && typeof pt.value === 'number' && Number.isFinite(pt.value))
            .slice(0, 10)
            .map((pt: any, idx: number) => ({
              id: String(pt.id || `pt_${idx + 1}`),
              label: String(pt.label || `Item ${idx + 1}`).slice(0, 32),
              value: pt.value,
              formattedValue: pt.formattedValue ? String(pt.formattedValue).slice(0, 28) : undefined,
              unit: pt.unit ? String(pt.unit).slice(0, 20) : undefined,
              group: pt.group ? String(pt.group).slice(0, 30) : undefined,
              note: pt.note ? String(pt.note).slice(0, 160) : undefined,
              status: normalizeVerification(pt.status),
              sourceIndex: typeof pt.sourceIndex === 'number' ? pt.sourceIndex : undefined,
            })),
        }
      : null;

  const comparison =
    raw.comparison &&
    typeof raw.comparison === 'object' &&
    Array.isArray(raw.comparison.columns) &&
    raw.comparison.columns.length >= 2 &&
    Array.isArray(raw.comparison.rows) &&
    raw.comparison.rows.length > 0
      ? {
          id: String(raw.comparison.id || 'comparison_main'),
          title: String(raw.comparison.title || 'Comparison').slice(0, 90),
          columns: raw.comparison.columns.slice(0, 5).map((col: any) => String(col).slice(0, 40)),
          rows: raw.comparison.rows.slice(0, 7).map((r: any) => ({
            attribute: String(r.attribute || 'Attribute').slice(0, 50),
            values: Array.isArray(r.values) ? r.values.slice(0, 5).map((v: any) => String(v ?? '—').slice(0, 90)) : [],
            winnerIndex: typeof r.winnerIndex === 'number' ? r.winnerIndex : undefined,
            status: normalizeVerification(r.status),
          })),
          summary: raw.comparison.summary ? String(raw.comparison.summary).slice(0, 200) : undefined,
        }
      : null;

  const timeline = Array.isArray(raw.timeline) && raw.timeline.length > 0
    ? raw.timeline.slice(0, 6).map((t: any, idx: number) => ({
        id: String(t.id || `tl_${idx + 1}`),
        dateOrStep: String(t.dateOrStep || `Step ${idx + 1}`).slice(0, 30),
        title: String(t.title || 'Milestone').slice(0, 80),
        detail: String(t.detail || '').slice(0, 220),
        status: normalizeVerification(t.status),
      }))
    : undefined;

  const diagram = Array.isArray(raw.diagram) && raw.diagram.length > 0
    ? raw.diagram.slice(0, 6).map((d: any, idx: number) => ({
        id: String(d.id || `node_${idx + 1}`),
        label: String(d.label || `Stage ${idx + 1}`).slice(0, 50),
        role: String(d.role || 'Component').slice(0, 40),
        detail: d.detail ? String(d.detail).slice(0, 180) : undefined,
        connectsTo: Array.isArray(d.connectsTo) ? d.connectsTo.map(String) : undefined,
      }))
    : undefined;

  const mapPoints = Array.isArray(raw.mapPoints) && raw.mapPoints.length > 0
    ? raw.mapPoints
        .filter((p: any) => p && typeof p.lat === 'number' && typeof p.lng === 'number')
        .slice(0, 8)
        .map((p: any, idx: number) => ({
          id: String(p.id || `geo_${idx + 1}`),
          name: String(p.name || 'Location').slice(0, 50),
          region: String(p.region || 'Global').slice(0, 40),
          lat: Math.max(-85, Math.min(85, p.lat)),
          lng: Math.max(-180, Math.min(180, p.lng)),
          metricLabel: p.metricLabel ? String(p.metricLabel).slice(0, 40) : undefined,
          detail: String(p.detail || '').slice(0, 180),
          sourceUrl: typeof p.sourceUrl === 'string' && /^https?:\/\//i.test(p.sourceUrl) ? p.sourceUrl : undefined,
        }))
    : undefined;

  const availableViews: string[] = ['overview'];
  if ((chart && chart.data.length > 0) || cards.some((c: any) => c.kind === 'statistics' || (c.metrics && c.metrics.length > 0))) {
    availableViews.push('statistics');
  }
  if (comparison) availableViews.push('comparison');
  if (timeline) availableViews.push('timeline');
  if (diagram) availableViews.push('diagram');
  if (mapPoints && mapPoints.length > 0) availableViews.push('map');
  if (mergedSources.length > 0 || groundingMode !== 'live-search') {
    availableViews.push('sources');
  }

  const requestedActiveView = String(raw.activeView || 'overview');
  const activeView = availableViews.includes(requestedActiveView) ? requestedActiveView : availableViews[0];

  const dataMode =
    mergedSources.length > 0
      ? 'live-search'
      : groundingMode === 'model-knowledge'
      ? 'model-knowledge'
      : 'model-knowledge';

  const notice =
    groundingNotice ||
    (mergedSources.length === 0
      ? 'Live web citations were not attached; analytical figures marked as estimates reflect model knowledge.'
      : undefined);

  return {
    id: String(raw.id || `pres_${Date.now()}`),
    title: String(raw.title || 'Spatial Intelligence Brief').slice(0, 100),
    topic: String(raw.topic || raw.title || 'Analysis').slice(0, 80),
    summary: String(raw.summary || '').slice(0, 320),
    activeView,
    availableViews,
    cards,
    chart: chart && chart.data.length > 0 ? chart : null,
    comparison,
    timeline,
    diagram,
    mapPoints,
    sources: mergedSources,
    dataStatus: {
      mode: dataMode,
      ...(notice ? { notice } : {}),
      retrievedAt: Date.now(),
    },
    focusCardId: raw.focusCardId ? String(raw.focusCardId) : cards[0]?.id,
  };
}

// Extract structured JSON from Gemini text output safely
function parseStructuredResponse(rawText: string | undefined, fallbackText: string) {
  const cleaned = (rawText || '').trim();
  if (!cleaned) {
    return {
      response: fallbackText,
      mode: 'companion' as const,
      presentationAction: 'keep' as const,
      presentation: null,
      focusCardId: null,
      targetView: null,
      emotion: 'idle',
      sentiment: 'neutral',
      speaking_state: true,
      requires_confirmation: false,
    };
  }

  const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = jsonMatch ? jsonMatch[1].trim() : cleaned;

  try {
    const parsed = JSON.parse(candidate);
    const mode = parsed.mode === 'intelligence' ? 'intelligence' : 'companion';
    const validActions = ['open', 'update', 'close', 'focus_card', 'switch_view', 'keep'];
    const presentationAction = validActions.includes(parsed.presentationAction)
      ? parsed.presentationAction
      : mode === 'intelligence' && parsed.presentation
      ? 'open'
      : 'keep';

    return {
      response: parsed.response || fallbackText,
      mode,
      presentationAction,
      presentation: parsed.presentation || null,
      focusCardId: parsed.focusCardId ? String(parsed.focusCardId) : null,
      targetView: parsed.targetView ? String(parsed.targetView) : null,
      emotion: parsed.emotion || 'idle',
      sentiment: parsed.sentiment || 'neutral',
      speaking_state: parsed.speaking_state ?? true,
      suggested_action: parsed.suggested_action,
      intelligence_card: parsed.intelligence_card,
      requires_confirmation: Boolean(parsed.requires_confirmation),
      pending_action: parsed.pending_action || null,
    };
  } catch {
    return {
      response: cleaned,
      mode: 'companion' as const,
      presentationAction: 'keep' as const,
      presentation: null,
      focusCardId: null,
      targetView: null,
      emotion: 'idle',
      sentiment: 'neutral',
      speaking_state: true,
      requires_confirmation: false,
    };
  }
}

// Generate speech audio via Gemini TTS (gemini-3.8-flash-lite-tts)
async function synthesizeSpeechWav(
  text: string,
  voiceName: string = 'Kore',
  emotion: string = 'happy'
): Promise<string | null> {
  if (!ttsAi || !text.trim()) return null;

  const validVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const selectedVoice = validVoices.includes(voiceName) ? voiceName : 'Kore';

  const styleByEmotion: Record<string, string> = {
    happy: 'Warm, friendly, cheerful, and natural conversational companion',
    excited: 'Upbeat, enthusiastic, bright, and genuinely energized',
    curious: 'Engaged, inquisitive, warm, and conversational',
    focused: 'Clear, steady, articulate, and composed',
    concerned: 'Gentle, empathetic, supportive, and reassuring',
    surprised: 'Lively, expressive, and warm',
    confused: 'Thoughtful, gentle, and inquisitive',
    idle: 'Calm, pleasant, and natural',
  };

  const abortController = new AbortController();
  const timeoutId = setTimeout(() => abortController.abort(), 12000);

  try {
    const response = await ttsAi.models.generateContent({
      model: TTS_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.slice(0, 1200),
              speechMetadata: {
                style: styleByEmotion[emotion] || styleByEmotion.idle,
              },
            } as any,
          ],
        },
      ],
      config: {
        abortSignal: abortController.signal,
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return base64Audio || null;
  } catch (err: any) {
    console.warn('[TTS] Gemini TTS unavailable, client can fall back to Web Speech:', err?.message || err);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Mastra Tool Definitions (Single Source of Truth for Agent Capabilities)
const researchWebTool = createTool({
  id: 'researchWeb',
  description: 'Research real-world topics, news, technology, or facts using Gemini Search Grounding.',
  inputSchema: z.object({
    query: z.string().describe('The specific topic or question to research.'),
  }),
  execute: async (inputData) => {
    if (!ai) return { error: 'Gemini API not initialized' };
    try {
      const { result: searchResp } = await callWithResilience(
        'researchWebSearch',
        (model, abortSignal) =>
          ai.models.generateContent({
            model,
            contents: inputData.query,
            config: {
              abortSignal,
              tools: [{ googleSearch: {} }],
              ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          }),
        CHAT_MODEL_CHAIN,
        20000
      );
      const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = chunks
        .map((c: any) => (c.web ? { title: c.web.title, url: c.web.uri } : null))
        .filter(Boolean)
        .slice(0, 4);
      return {
        query: inputData.query,
        groundingMode: 'google-search',
        summary: searchResp.text || 'Search completed.',
        sources,
      };
    } catch (searchErr: any) {
      // Honest fallback to Gemini model synthesis if live search quota is limited
      const { result } = await callWithResilience(
        'researchWebFallback',
        (model, abortSignal) =>
          ai.models.generateContent({
            model,
            contents: `Provide a concise, factual research briefing on: ${inputData.query}`,
            config: {
              abortSignal,
              ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          }),
        CHAT_MODEL_CHAIN,
        20000
      );
      return {
        query: inputData.query,
        groundingMode: 'model-knowledge',
        notice: 'Live Google Search grounding unavailable on current quota; synthesized using Gemini knowledge.',
        summary: result.text || 'No summary generated.',
        sources: [],
      };
    }
  },
});

const getUserProfileTool = createTool({
  id: 'getUserProfile',
  description: 'Retrieve current user profile data, role, goals, and projects.',
  inputSchema: z.object({}),
  execute: async () => ({ name: 'User', role: 'Creator' }),
});

const saveMemoryTool = createTool({
  id: 'saveMemory',
  description: 'Save a verified fact or user preference to persistent memory.',
  inputSchema: z.object({
    fact: z.string().describe('The fact or preference to remember.'),
    category: z.string().optional().describe('Category (Preferences, Workflow, Personal, Goals).'),
  }),
  execute: async (inputData) => ({
    success: true,
    savedFact: inputData.fact,
    category: inputData.category || 'General',
    timestamp: Date.now(),
  }),
});

interface SessionSummaryResult {
  headline: string;
  summary: string;
  topics: string[];
  nextStep?: string;
  modelUsed: string;
}

async function generateSessionSummary(
  interactions: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<SessionSummaryResult> {
  if (!ai) {
    throw new Error('Gemini API key is not configured on the server.');
  }
  const transcript = interactions
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.trim()}`)
    .join('\n');

  const { result, modelUsed } = await callWithResilience('sessionSummary', (model, abortSignal) =>
    ai.models.generateContent({
      model,
      contents: `Summarize the following recent user-assistant interactions into a concise card for the user's Control Center.\n\nTranscript:\n${transcript}`,
      config: {
        abortSignal,
        ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        systemInstruction:
          'You are a concise session summarizer. Produce a crisp, factual 1-2 sentence overview of what the user and assistant covered, a short headline (3-6 words), up to 3 brief topic labels, and an optional short next step if one is naturally implied.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: {
              type: Type.STRING,
              description: 'Short 3-6 word title summarizing the session focus.',
            },
            summary: {
              type: Type.STRING,
              description: 'Concise 1-2 sentence summary of the interactions.',
            },
            topics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 3 concise 1-2 word topic keywords.',
            },
            nextStep: {
              type: Type.STRING,
              description: 'Optional brief suggested follow-up or next action.',
            },
          },
          required: ['headline', 'summary', 'topics'],
        },
      },
    })
  );

  const parsed = JSON.parse((result.text || '{}').trim());
  return {
    headline: String(parsed.headline || 'Recent Session Overview'),
    summary: String(parsed.summary || 'Summarized recent assistant interactions.'),
    topics: Array.isArray(parsed.topics) ? parsed.topics.slice(0, 3).map(String) : [],
    nextStep: parsed.nextStep ? String(parsed.nextStep) : undefined,
    modelUsed,
  };
}

const summarizeSessionTool = createTool({
  id: 'summarizeSession',
  description: 'Summarize up to the last 5 user-assistant interactions into a concise structured session card.',
  inputSchema: z.object({
    interactions: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string(),
        })
      )
      .max(10),
  }),
  execute: async (inputData) => generateSessionSummary(inputData.interactions),
});

// Initialize Mastra Agent for FACE AI
const faceAgent = new Agent({
  id: 'face-agent',
  name: 'FACE Agent',
  instructions: `You are FACE AI, a warm, empathetic, genuinely helpful, and intelligent Personal AI Companion and Agent.`,
  model: `google/${PRIMARY_CHAT_MODEL}`,
  tools: {
    researchWeb: researchWebTool,
    getUserProfile: getUserProfileTool,
    saveMemory: saveMemoryTool,
    summarizeSession: summarizeSessionTool,
  },
});

// Gemini Function Declarations for Multi-Turn Tool Orchestration
const functionDeclarations: any[] = [
  {
    name: 'getCurrentDateTime',
    description: 'Get the current real-world date, time, and day of the week.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'getUserProfile',
    description: 'Retrieve the current user profile, role, goals, and active projects.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'recallMemories',
    description: 'Retrieve saved user preferences and persistent memories.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING, description: 'Optional keyword to filter memories.' },
      },
    },
  },
  {
    name: 'saveMemory',
    description: 'Save a new user preference, fact, or goal to persistent memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: { type: Type.STRING, description: 'The exact fact or preference to remember.' },
        category: { type: Type.STRING, description: 'Category such as Preferences, Workflow, Goals, or Personal.' },
      },
      required: ['fact'],
    },
  },
  {
    name: 'createTask',
    description: 'Create an actionable task or reminder in the user task list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear title of the task.' },
        notes: { type: Type.STRING, description: 'Optional details or steps.' },
        dueDate: { type: Type.STRING, description: 'Optional due date or time.' },
      },
      required: ['title'],
    },
  },
  {
    name: 'listTasks',
    description: 'List all tasks currently stored for the user.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'updateTask',
    description: 'Update the status or notes of an existing task.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskIdOrTitle: { type: Type.STRING, description: 'The task ID or matching title.' },
        status: { type: Type.STRING, description: 'New status: pending, running, completed, or cancelled.' },
        notes: { type: Type.STRING, description: 'Updated notes.' },
      },
      required: ['taskIdOrTitle', 'status'],
    },
  },
  {
    name: 'researchWeb',
    description: 'Research real-world information, current facts, or topics on the web.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Specific research query.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'analyzeUrl',
    description: 'Read and summarize the content of a specific web URL provided by the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'The full HTTP/HTTPS URL to analyze.' },
        question: { type: Type.STRING, description: 'What to extract or summarize from the URL.' },
      },
      required: ['url'],
    },
  },
  {
    name: 'requestSensitiveAction',
    description: 'Prepare a sensitive external action (send email, schedule calendar event, or modify Drive file) that requires user confirmation before execution.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        service: { type: Type.STRING, description: 'email, calendar, or storage' },
        actionSummary: { type: Type.STRING, description: 'Human-readable summary of the proposed action.' },
        details: { type: Type.STRING, description: 'Parameters or message body.' },
      },
      required: ['service', 'actionSummary'],
    },
  },
];

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(ai),
    mastraAgent: faceAgent.name,
    primaryModel: PRIMARY_CHAT_MODEL,
    fallbackModel: FALLBACK_CHAT_MODEL,
    ttsModel: TTS_MODEL,
    transcribeModel: TRANSCRIBE_MODEL,
  });
});

app.post('/api/assistant/message', async (req, res) => {
  const sessionId = req.body?.sessionId || `session_${Date.now()}`;
  const userKey = req.body?.userId || req.body?.userContext?.profile?.email || 'guest';
  console.log(`[AgentLifecycle] Request received (Session: ${sessionId}, UserKey: ${userKey}, Messages: ${req.body?.messages?.length || 0})`);

  try {
    const {
      messages,
      userContext,
      includeAudio = false,
      voiceName = 'Kore',
      attachment = null,
      intentHint = null,
      presentationContext = null,
    } = req.body;
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const activePresentationContext =
      presentationContext && typeof presentationContext === 'object' ? presentationContext : null;
    const clientIntent = intentHint && typeof intentHint === 'object' ? intentHint : null;

    const systemInstruction = `You are FACE AI, a minimalist, intelligent, face-led digital companion with an adaptive Spatial Presentation Environment.
You seamlessly choose between two communication modes based on whether visual spatial information genuinely adds value:

1. "companion" MODE (Face-Only Close-Up):
   - Use for greetings, casual conversation, everyday questions, opinions, short explanations, personal check-ins, and conceptual definitions (e.g., "What is artificial intelligence?").
   - Set "mode": "companion" and "presentation": null. Keep spoken reply crisp, natural, and human (1–3 sentences).
   - If the user asks to close the presentation, return to normal conversation, or changes subject to casual chat, set "mode": "companion" and "presentationAction": "close".

2. "intelligence" MODE (Pulled-Back Spatial Presenter):
   - Use ONLY when visual structure genuinely helps: real-world research, market intelligence, company/product comparisons, statistics/charts, business/financial analysis, timelines, architecture diagrams, geographic distributions, or multi-part structured reports.
   - Do NOT trigger intelligence mode just because a text answer is slightly long.
   - Whenever current information, market data, statistics, or company comparisons are requested (or clientIntent.requiresRealWorldResearch is true), YOU MUST call the "researchWeb" tool first to retrieve real-world data and citations.
   - STRICT HONESTY RULE: Never fabricate numbers, statistics, market shares, dates, or URLs. Mark numbers "verified" ONLY if supported by retrieved researchWeb results (and link sourceIndex to the sources array). Otherwise mark as "estimate" or omit unavailable figures and note the limitation in your spoken explanation.
   - Choose ONLY the visual formats that fit the request (e.g., comparison + chart for comparing companies; timeline for chronology; mapPoints with real lat/lng ONLY when geographically relevant). Populate 2–4 concise, scannable cards placed across spatial slots ("left", "right", "top-left", "top-right", "bottom").
   - Speak as an active presenter: briefly explain the key finding and direct attention to the cards/charts on screen without reading every raw table row aloud.

3. FOLLOW-UPS ON ACTIVE PRESENTATION:
   - Active Presentation Context: ${JSON.stringify(activePresentationContext || { currentMode: 'companion' })}
   - Client Intent Hint: ${JSON.stringify(clientIntent || {})}
   - If the user asks about the displayed chart, card, numbers, or sources (e.g., "What does this chart mean?", "Explain this card", "Show the sources"), keep "mode": "intelligence", reference the selected chart point or card directly in your spoken explanation, and set "presentationAction": "keep" or "switch_view" (with "targetView") or "focus_card" (with "focusCardId") without discarding the deck unless updating it ("presentationAction": "update").

IMPORTANT OUTPUT FORMAT:
After completing any needed tool calls, return ONLY valid JSON with this structure:
{
  "response": "Natural conversational or presenter reply to speak aloud.",
  "mode": "companion | intelligence",
  "presentationAction": "open | update | close | focus_card | switch_view | keep",
  "targetView": "overview | statistics | comparison | timeline | diagram | map | sources (optional)",
  "focusCardId": "card id to highlight (optional)",
  "presentation": {
    "title": "Concise presentation title",
    "topic": "Short topic label",
    "summary": "1-2 sentence executive synthesis",
    "activeView": "overview | statistics | comparison | timeline | diagram | map | sources",
    "cards": [
      {
        "id": "card_1",
        "title": "Card title",
        "subtitle": "Optional concise kicker",
        "summary": "Clear key finding in 1-2 sentences",
        "details": ["Supporting point 1", "Supporting point 2"],
        "kind": "insight | statistics | comparison | timeline | diagram | map | conclusion",
        "verification": "verified | estimate | unavailable",
        "spatialSlot": "left | right | top-left | top-right | bottom",
        "metrics": [{ "label": "Metric", "value": "42%", "unit": "share", "delta": "+4%", "status": "verified | estimate", "sourceIndex": 0 }]
      }
    ],
    "chart": {
      "title": "Chart title",
      "subtitle": "Units & scope",
      "kind": "bar | line | comparison_bar",
      "yAxisLabel": "Unit",
      "takeaway": "One-sentence key takeaway",
      "data": [{ "id": "pt_1", "label": "Label", "value": 42, "formattedValue": "42%", "note": "Context for this data point", "status": "verified | estimate", "sourceIndex": 0 }]
    },
    "comparison": {
      "title": "Comparison title",
      "columns": ["Attribute", "Entity A", "Entity B"],
      "rows": [{ "attribute": "Focus", "values": ["Focus", "Val A", "Val B"], "winnerIndex": 1, "status": "verified | estimate" }],
      "summary": "Brief takeaway"
    },
    "timeline": [{ "dateOrStep": "2025", "title": "Milestone", "detail": "Concise detail", "status": "verified | estimate" }],
    "diagram": [{ "id": "n1", "label": "Stage", "role": "Role", "detail": "Brief detail", "connectsTo": ["n2"] }],
    "mapPoints": [{ "name": "City/Country", "region": "Region", "lat": 37.77, "lng": -122.41, "metricLabel": "Hub", "detail": "Geographic finding" }],
    "sources": [{ "title": "Source title", "url": "https://..." }]
  }
}
Omit unused optional presentation subfields (set them to null) and set "presentation": null whenever "mode" is "companion".

User Profile: ${JSON.stringify(userContext?.profile || {})}
Saved Memories: ${JSON.stringify(userContext?.memories || [])}`;

    const history = messages.slice(0, -1).map((m: any) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.content || '') }],
    }));
    const lastMessage = String(messages[messages.length - 1]?.content || '');

    let outgoingMessage: string | any[] = lastMessage;
    if (attachment && typeof attachment === 'object') {
      if (attachment.kind === 'image' && attachment.dataBase64) {
        outgoingMessage = [
          { text: lastMessage || `Please inspect this attached image (${attachment.name || 'image'}).` },
          {
            inlineData: {
              mimeType: String(attachment.mimeType || 'image/png'),
              data: String(attachment.dataBase64),
            },
          },
        ];
      } else if (attachment.kind === 'text' && attachment.textContent) {
        outgoingMessage = `[Attached file: ${String(attachment.name || 'document')}]\n${String(attachment.textContent).slice(0, 12000)}\n\nUser message: ${lastMessage || 'Please review this attached file.'}`;
      }
    }

    const toolCallsLog: any[] = [];
    const memoryMutations: Array<{ action: 'add'; fact: string; category: string }> = [];
    const taskMutations: Array<{ action: 'create' | 'update'; task: ServerTask }> = [];
    let pendingAction: any = null;
    let collectedResearchSources: Array<{ title: string; url: string }> = [];
    let researchGroundingMode: 'live-search' | 'model-knowledge' | 'none' = 'none';
    let researchGroundingNotice: string | undefined;

    // Proactively gather real-world search grounding before composing spatial intelligence
    if (clientIntent?.requiresRealWorldResearch && typeof outgoingMessage === 'string' && lastMessage.trim()) {
      try {
        const preResearch = await researchWebTool.execute!({ query: lastMessage }, {} as any);
        if (preResearch && typeof preResearch === 'object') {
          if (Array.isArray((preResearch as any).sources)) {
            collectedResearchSources = (preResearch as any).sources;
          }
          if ((preResearch as any).groundingMode === 'google-search') {
            researchGroundingMode = 'live-search';
          } else if ((preResearch as any).groundingMode === 'model-knowledge') {
            researchGroundingMode = 'model-knowledge';
            researchGroundingNotice = (preResearch as any).notice;
          }
          toolCallsLog.push({ tool: 'researchWeb', args: { query: lastMessage }, status: 'completed', result: preResearch });
          const summaryBlock = String((preResearch as any).summary || '').slice(0, 2600);
          const sourceLines = collectedResearchSources
            .map((s, idx) => `[${idx}] ${s.title} — ${s.url}`)
            .join('\n');
          outgoingMessage = `${lastMessage}\n\n[RETRIEVED REAL-WORLD RESEARCH (${researchGroundingMode})]\n${summaryBlock}${sourceLines ? `\n\n[SOURCES]\n${sourceLines}` : ''}`;
        }
      } catch (preErr: any) {
        console.warn('[AgentLifecycle] Pre-research unavailable:', preErr?.message || preErr);
        researchGroundingNotice = 'Live web search was temporarily unavailable; analytical estimates are labeled accordingly.';
      }
    }

    const { result: finalRawResponse, modelUsed } = await callWithResilience(
      'assistantChat',
      async (model, abortSignal) => {
        const chat = ai.chats.create({
          model,
          config: {
            abortSignal,
            systemInstruction,
            tools: [{ functionDeclarations }],
            ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
          history,
        });

        let response: GenerateContentResponse = await chat.sendMessage({ message: outgoingMessage });
        let attempts = 0;

        while (response.functionCalls && response.functionCalls.length > 0 && attempts < 4) {
          attempts++;
          const functionResponses: any[] = [];

          for (const call of response.functionCalls) {
            const name = call.name || '';
            const args = (call.args || {}) as Record<string, any>;
            console.log(`[AgentLifecycle] Executing tool #${attempts}: ${name}`, args);

            let toolResult: any;
            try {
              if (name === 'getCurrentDateTime') {
                const now = new Date();
                toolResult = {
                  iso: now.toISOString(),
                  readable: now.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }),
                };
              } else if (name === 'getUserProfile') {
                toolResult = userContext?.profile || { name: 'Friend', role: 'User' };
              } else if (name === 'recallMemories') {
                const mems = userContext?.memories || [];
                const topic = String(args.topic || '').toLowerCase();
                const filtered = topic
                  ? mems.filter((m: any) => String(m.fact || '').toLowerCase().includes(topic))
                  : mems;
                toolResult = { count: filtered.length, memories: filtered };
              } else if (name === 'saveMemory') {
                const fact = String(args.fact || '').trim();
                const category = String(args.category || 'General').trim();
                const looksSensitive = /\b(sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[a-zA-Z0-9]{20,}|password|passcode|private\s*key|seed\s*phrase)\b/i.test(fact) || /\b\d{3}-\d{2}-\d{4}\b/.test(fact);
                if (!fact) {
                  toolResult = { success: false, error: 'Fact cannot be empty' };
                } else if (looksSensitive) {
                  toolResult = { success: false, error: 'Refused to save sensitive credential or ID to memory automatically.' };
                } else {
                  memoryMutations.push({ action: 'add', fact, category });
                  toolResult = { success: true, savedFact: fact, category };
                }
              } else if (name === 'createTask') {
                const tasks = getUserTasks(userKey);
                const newTask: ServerTask = {
                  id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  title: String(args.title || 'Untitled Task'),
                  notes: args.notes ? String(args.notes) : undefined,
                  dueDate: args.dueDate ? String(args.dueDate) : undefined,
                  status: 'pending',
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                };
                tasks.unshift(newTask);
                taskMutations.push({ action: 'create', task: newTask });
                toolResult = { success: true, task: newTask };
              } else if (name === 'listTasks') {
                toolResult = { tasks: getUserTasks(userKey) };
              } else if (name === 'updateTask') {
                const tasks = getUserTasks(userKey);
                const needle = String(args.taskIdOrTitle || '').toLowerCase();
                const target = tasks.find(
                  (t) => t.id.toLowerCase() === needle || t.title.toLowerCase().includes(needle)
                );
                if (!target) {
                  toolResult = { success: false, error: `No task matching "${args.taskIdOrTitle}" found.` };
                } else {
                  target.status = (args.status as ServerTask['status']) || target.status;
                  if (args.notes) target.notes = String(args.notes);
                  target.updatedAt = Date.now();
                  taskMutations.push({ action: 'update', task: { ...target } });
                  toolResult = { success: true, updatedTask: target };
                }
              } else if (name === 'researchWeb') {
                toolResult = await researchWebTool.execute!({ query: String(args.query || '') }, {} as any);
                if (toolResult && typeof toolResult === 'object') {
                  if (Array.isArray((toolResult as any).sources)) {
                    collectedResearchSources = (toolResult as any).sources;
                  }
                  if ((toolResult as any).groundingMode === 'google-search') {
                    researchGroundingMode = 'live-search';
                  } else if ((toolResult as any).groundingMode === 'model-knowledge') {
                    researchGroundingMode = 'model-knowledge';
                    researchGroundingNotice = (toolResult as any).notice;
                  }
                }
              } else if (name === 'analyzeUrl') {
                const { result: urlRes } = await callWithResilience(
                  'analyzeUrl',
                  (innerModel, innerSignal) =>
                    ai.models.generateContent({
                      model: innerModel,
                      contents: `${args.question || 'Summarize the key points from this page:'} ${args.url}`,
                      config: {
                        abortSignal: innerSignal,
                        tools: [{ urlContext: {} }],
                        ...(innerModel.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
                      },
                    }),
                  CHAT_MODEL_CHAIN,
                  20000
                );
                toolResult = { url: args.url, summary: urlRes.text || 'Unable to extract content.' };
              } else if (name === 'requestSensitiveAction') {
                const integration = integrationsState.find((i) => i.id === args.service);
                pendingAction = {
                  id: `act_${Date.now()}`,
                  tool: args.service,
                  description: String(args.actionSummary || 'External action'),
                  args,
                  originalRequest: lastMessage,
                };
                toolResult = {
                  status: 'awaiting_confirmation',
                  integrationConnected: Boolean(integration?.connected),
                  message: integration?.connected
                    ? 'Prepared action. User confirmation is required before executing.'
                    : `${integration?.name || args.service} is not connected via OAuth yet. Ask the user to connect it in Control Center > Integration Center or confirm next steps.`,
                };
              } else {
                toolResult = { error: `Unknown tool: ${name}` };
              }

              toolCallsLog.push({ tool: name, args, status: 'completed', result: toolResult });
            } catch (toolErr: any) {
              toolResult = { error: toolErr?.message || 'Tool execution error' };
              toolCallsLog.push({ tool: name, args, status: 'failed', result: toolResult });
            }

            functionResponses.push({
              functionResponse: {
                ...(call.id ? { id: call.id } : {}),
                name,
                response: { result: toolResult },
              },
            });
          }

          response = await chat.sendMessage({ message: functionResponses });
        }

        return response;
      },
      CHAT_MODEL_CHAIN,
      45000
    );

    const parsed = parseStructuredResponse(
      finalRawResponse.text,
      "I'm right here with you! Could you tell me a bit more?"
    );

    if (pendingAction) {
      parsed.requires_confirmation = true;
      parsed.pending_action = pendingAction;
      parsed.emotion = 'curious';
    }

    const sanitizedPresentation =
      parsed.mode === 'intelligence' && parsed.presentation
        ? sanitizePresentationPayload(
            parsed.presentation,
            collectedResearchSources,
            researchGroundingMode,
            researchGroundingNotice
          )
        : null;

    if (parsed.mode === 'intelligence' && !sanitizedPresentation && parsed.presentationAction === 'open') {
      parsed.mode = 'companion';
      parsed.presentationAction = 'keep';
    }

    // Optional inline TTS generation so voice replies immediately
    let audioBase64: string | null = null;
    if (includeAudio && parsed.response) {
      audioBase64 = await synthesizeSpeechWav(parsed.response, voiceName, parsed.emotion);
    }

    console.log(
      `[AgentLifecycle] Completed via ${modelUsed} (Mode: ${parsed.mode}, Action: ${parsed.presentationAction}, Tools: ${toolCallsLog.length}, Sources: ${collectedResearchSources.length})`
    );

    if (collectedResearchSources.length > 0 && parsed.intelligence_card) {
      parsed.intelligence_card = {
        ...parsed.intelligence_card,
        cardType: parsed.intelligence_card.cardType || 'research',
        sources: collectedResearchSources,
      };
    }

    res.json({
      ...parsed,
      presentation: sanitizedPresentation,
      modelUsed,
      toolCalls: toolCallsLog,
      memoryMutations,
      taskMutations,
      researchSources: collectedResearchSources,
      tasks: getUserTasks(userKey),
      audioBase64,
    });
  } catch (err: any) {
    console.error('[AgentLifecycle] Error:', err);
    res.status(500).json({ error: err?.message || 'Internal server error processing AI message.' });
  }
});

// Summarize up to the last 5 user-assistant interactions for the Control Center Session Summary card
app.post('/api/assistant/session-summary', async (req, res) => {
  const sessionId = req.body?.sessionId || `session_${Date.now()}`;
  const rawInteractions = Array.isArray(req.body?.interactions) ? req.body.interactions : [];

  try {
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
    }

    const sanitized = rawInteractions
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-10)
      .map((m: any) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content.trim().slice(0, 1200),
      }));

    if (sanitized.length === 0) {
      return res.status(400).json({ error: 'At least one interaction is required to generate a summary.' });
    }

    const userTurnCount = sanitized.filter((m: any) => m.role === 'user').length;
    const interactionCount = Math.min(5, Math.max(userTurnCount, Math.ceil(sanitized.length / 2)));

    console.log(
      `[AgentLifecycle] Session summary task started (Session: ${sessionId}, Messages: ${sanitized.length}, Interactions: ${interactionCount})`
    );

    const summaryResult = await generateSessionSummary(sanitized);

    console.log(
      `[AgentLifecycle] Session summary task completed via ${summaryResult.modelUsed} (Interactions: ${interactionCount})`
    );

    res.json({
      ...summaryResult,
      interactionCount,
      generatedAt: Date.now(),
    });
  } catch (err: any) {
    console.error('[AgentLifecycle] Session summary error:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate session summary.' });
  }
});

// Dedicated Gemini TTS endpoint for natural human-like speech output
app.post('/api/assistant/speak', async (req, res) => {
  try {
    const { text, voiceName = 'Kore', emotion = 'happy' } = req.body || {};
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key not configured.' });
    }
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const audioBase64 = await synthesizeSpeechWav(text, voiceName, emotion);
    if (!audioBase64) {
      return res.status(503).json({ error: 'Gemini TTS temporarily unavailable.' });
    }
    res.json({ audioBase64, mimeType: 'audio/wav', voiceName });
  } catch (err: any) {
    console.error('[TTS] Endpoint error:', err);
    res.status(500).json({ error: err?.message || 'TTS generation failed.' });
  }
});

// Real audio transcription endpoint using Gemini 3.5 Transcribe / Flash Lite fallback
app.post('/api/assistant/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body || {};
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key not configured.' });
    }
    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio data is required.' });
    }

    let transcriptText = '';

    // Try dedicated transcription model first, fall back across active multimodal Gemini models
    for (const model of [TRANSCRIBE_MODEL, 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']) {
      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), 10000);
      try {
        const resp = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType, data: audioBase64 } },
              { text: 'Transcribe the spoken speech in this audio accurately and concisely. Return only the transcribed words.' },
            ],
          },
          config: {
            abortSignal: abortController.signal,
            ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });

        const parts = resp.candidates?.[0]?.content?.parts || [];
        const extracted =
          resp.text ||
          parts
            .map((p: any) => p.text || p.audioTranscription?.text || '')
            .filter(Boolean)
            .join(' ')
            .trim();

        if (extracted) {
          transcriptText = extracted;
          break;
        }
      } catch (err: any) {
        console.warn(`[Transcribe] ${model} failed:`, err?.message || err);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (!transcriptText) {
      return res.status(422).json({ error: 'Could not hear clear speech in the recording. Please try again.' });
    }

    res.json({ transcript: transcriptText.trim() });
  } catch (err: any) {
    console.error('[Transcribe] Error:', err);
    res.status(500).json({ error: err?.message || 'Transcription failed.' });
  }
});

// Execute or cancel user-confirmed pending action
app.post('/api/assistant/confirm', async (req, res) => {
  try {
    const { action, approved } = req.body || {};
    if (!action) {
      return res.status(400).json({ error: 'Pending action is required.' });
    }
    if (!approved) {
      return res.json({
        status: 'cancelled',
        response: `Okay, I cancelled "${action.description}". Nothing was changed.`,
        emotion: 'idle',
      });
    }

    const integration = integrationsState.find((i) => i.id === action.tool);
    if (!integration?.connected) {
      return res.json({
        status: 'requires_oauth',
        response: `To execute "${action.description}", please connect ${integration?.name || action.tool} with OAuth credentials first in the Control Center.`,
        emotion: 'concerned',
      });
    }

    return res.json({
      status: 'completed',
      response: `Action approved: "${action.description}". Ready for connected ${integration.name} execution.`,
      emotion: 'happy',
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Confirmation error.' });
  }
});

app.get('/api/tasks', (req, res) => {
  const userKey = String(req.query.userId || 'guest');
  res.json({ tasks: getUserTasks(userKey) });
});

app.get('/api/integrations', (_req, res) => {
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
