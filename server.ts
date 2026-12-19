import express from 'express';
import { createServer as createViteServer } from 'vite';
import http from 'http';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, GenerateContentResponse, ThinkingLevel } from '@google/genai';
import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { SceneDataValidator } from './src/engines/SceneDataValidator';
import { SpatialIntelligenceEngine } from './src/engines/SpatialIntelligenceEngine';
import { CompanionPersonalityEngine } from './src/engines/CompanionPersonalityEngine';
import { EmotionContextInterpreter } from './src/engines/EmotionContextInterpreter';
import { ExplanationEngine } from './src/engines/ExplanationEngine';
import {
  resolveSpeakingContext,
  resolveVoiceIdentity,
} from './src/profiles/CharacterProfile';
import { CompanionDeliveryTone, CompanionEmotion, ExpressionBlend } from './src/types';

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
const FAST_MODEL_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
];
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

// In-memory TTL caches for research grounding and verified OpenGraph article metadata
const researchCache = new Map<string, { expiresAt: number; value: any }>();
const articleMetaCache = new Map<
  string,
  { expiresAt: number; value: { publisher?: string; publishedDate?: string; imageUrl?: string } }
>();

function getCached<T>(map: Map<string, { expiresAt: number; value: T }>, key: string): T | null {
  const hit = map.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    map.delete(key);
    return null;
  }
  return hit.value;
}

function setCached<T>(map: Map<string, { expiresAt: number; value: T }>, key: string, value: T, ttlMs: number) {
  if (map.size > 160) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, { expiresAt: Date.now() + ttlMs, value });
}

/**
 * Incrementally extracts decoded characters from the `"response": "..."` field
 * while structured Gemini JSON is still streaming, enabling sub-second text/TTS start.
 */
class ResponseFieldStreamParser {
  private buffer = '';
  private started = false;
  private finished = false;
  private cursor = 0;
  private escaped = false;
  private unicodeDigits = '';
  private readingUnicode = false;
  private extractedText = '';

  hasFinishedResponse(): boolean {
    return this.finished;
  }

  getAccumulatedResponse(): string {
    return this.extractedText;
  }

  feed(chunk: string): string {
    if (this.finished || !chunk) return '';
    this.buffer += chunk;

    if (!this.started) {
      const m = /"response"\s*:\s*"/.exec(this.buffer);
      if (!m) return '';
      this.started = true;
      this.cursor = m.index + m[0].length;
    }

    let out = '';
    while (this.cursor < this.buffer.length && !this.finished) {
      const ch = this.buffer[this.cursor++];
      if (this.readingUnicode) {
        this.unicodeDigits += ch;
        if (this.unicodeDigits.length === 4) {
          const code = parseInt(this.unicodeDigits, 16);
          if (!Number.isNaN(code)) out += String.fromCharCode(code);
          this.readingUnicode = false;
          this.unicodeDigits = '';
        }
        continue;
      }
      if (this.escaped) {
        this.escaped = false;
        if (ch === 'n') out += '\n';
        else if (ch === 't') out += '\t';
        else if (ch === 'r') out += '\r';
        else if (ch === 'u') {
          this.readingUnicode = true;
          this.unicodeDigits = '';
        } else {
          out += ch;
        }
        continue;
      }
      if (ch === '\\') {
        this.escaped = true;
        continue;
      }
      if (ch === '"') {
        this.finished = true;
        break;
      }
      out += ch;
    }
    this.extractedText += out;
    return out;
  }
}

const VALID_COMPANION_EMOTIONS: CompanionEmotion[] = [
  'neutral',
  'calm',
  'happy',
  'laughing',
  'amused',
  'playful',
  'surprised',
  'shocked',
  'curious',
  'thinking',
  'confused',
  'concerned',
  'sad',
  'crying',
  'angry',
  'sleepy',
  'embarrassed',
  'excited',
  'focused',
  'listening',
  'speaking',
];

const VALID_DELIVERY_TONES: CompanionDeliveryTone[] = [
  'warm',
  'playful',
  'curious',
  'amused',
  'excited',
  'surprised',
  'thoughtful',
  'concerned',
  'focused',
  'explaining',
  'casual',
  'witty',
];

function normalizeCompanionEmotion(raw: any, fallback: CompanionEmotion = 'neutral'): CompanionEmotion {
  const val = String(raw || '').toLowerCase().trim() as CompanionEmotion;
  return VALID_COMPANION_EMOTIONS.includes(val) ? val : fallback;
}

function normalizeDeliveryTone(
  raw: any,
  emotion: CompanionEmotion,
  isExplainer: boolean = false
): CompanionDeliveryTone {
  const val = String(raw || '').toLowerCase().trim() as CompanionDeliveryTone;
  return VALID_DELIVERY_TONES.includes(val)
    ? val
    : EmotionContextInterpreter.emotionToTone(emotion, isExplainer);
}

/**
 * Extracts spoken text immediately from Path A fast-companion streams whether
 * the model starts with JSON `{"response":"...","emotion":"..."}` or plain text.
 */
class CompanionFastStreamExtractor {
  private decided = false;
  private isJsonMode = false;
  private leadingBuf = '';
  private jsonParser = new ResponseFieldStreamParser();

  feed(chunk: string): string {
    if (!chunk) return '';
    if (!this.decided) {
      this.leadingBuf += chunk;
      const trimmed = this.leadingBuf.trimStart();
      if (!trimmed) return '';
      this.decided = true;
      this.isJsonMode = trimmed.startsWith('{') || trimmed.startsWith('```');
      if (this.isJsonMode) {
        return this.jsonParser.feed(this.leadingBuf);
      }
      const out = this.leadingBuf;
      this.leadingBuf = '';
      return out;
    }
    return this.isJsonMode ? this.jsonParser.feed(chunk) : chunk;
  }
}

function parseCompanionFastOutput(
  rawText: string,
  userText: string
): { response: string; cue: ExpressionBlend } {
  const cleaned = rawText.trim();
  const inferred = EmotionContextInterpreter.interpret({
    faceState: 'speaking',
    userText,
    assistantText: cleaned,
    isSpeaking: true,
  });

  if (!cleaned) {
    return { response: '', cue: inferred };
  }

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : cleaned;
  let parsed: any = null;
  if (candidate.startsWith('{')) {
    try {
      parsed = JSON.parse(candidate);
    } catch {
      const start = candidate.indexOf('{');
      const end = candidate.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          parsed = JSON.parse(candidate.slice(start, end + 1));
        } catch {
          parsed = null;
        }
      }
    }
  }

  if (parsed && typeof parsed === 'object' && typeof parsed.response === 'string') {
    const userMood = EmotionContextInterpreter.inferUserMood(userText);
    const rawPrimary = normalizeCompanionEmotion(parsed.emotion, inferred.primary);
    const primary =
      (userMood === 'frustrated' || userMood === 'serious') &&
      ['angry', 'happy', 'laughing', 'amused', 'playful', 'excited'].includes(rawPrimary)
        ? 'concerned'
        : rawPrimary;
    const secondary = parsed.secondaryEmotion
      ? normalizeCompanionEmotion(parsed.secondaryEmotion, 'neutral')
      : inferred.secondary;
    const tone = normalizeDeliveryTone(parsed.tone, primary);
    return {
      response: parsed.response.trim(),
      cue: {
        primary,
        secondary: secondary !== primary ? secondary : null,
        secondaryWeight: 0.28,
        intensity: 0.92,
        deliveryTone: primary === 'concerned' ? 'concerned' : tone,
      },
    };
  }

  return { response: cleaned, cue: inferred };
}

function isSimpleFastCompanionTurn(
  lastMessage: string,
  intentHint: any,
  attachment: any,
  presentationContext: any,
  explainerMode: boolean = false
): boolean {
  if (attachment) return false;
  if (explainerMode) return false;
  if (intentHint?.isExplainerRequest) return false;
  if (intentHint?.requiresRealWorldResearch) return false;
  if (intentHint?.recommendedMode === 'intelligence') return false;
  if (presentationContext?.currentMode === 'intelligence' || presentationContext?.explainerActive) {
    return false;
  }
  if (
    /\b(remember|save|memory|task|remind|todo|email|calendar|drive|schedule|time|date|today|http:\/\/|https:\/\/|latest|news|research|compare|chart|statistics|stats|metrics|table|timeline|diagram|map|sources|explain|walk me through|break down|how does|how do)\b/i.test(
      lastMessage
    )
  ) {
    return false;
  }
  return true;
}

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

// Track temporary outages / quota exhaustion per model so multi-turn voice chat never stalls on exhausted models
const modelCooldownUntil = new Map<string, number>();

function isQuotaExhaustedError(err: any): boolean {
  const status = err?.status || err?.code;
  const msg = String(err?.message || '');
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('exceeded your current quota')
  );
}

function isDailyQuotaExhaustedError(err: any): boolean {
  const msg = String(err?.message || '');
  return (
    isQuotaExhaustedError(err) &&
    (/PerDay/i.test(msg) || /per day/i.test(msg) || /retry in \d+h/i.test(msg))
  );
}

function isTransientUnavailableError(err: any): boolean {
  const status = err?.status || err?.code;
  const msg = String(err?.message || '');
  return (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('Service Unavailable')
  );
}

function formatAttemptStatusNote(err: any, timedOut: boolean): string {
  if (timedOut) return 'timed out';
  if (isDailyQuotaExhaustedError(err)) return 'daily quota reached';
  if (isQuotaExhaustedError(err)) return 'rate limit (429)';
  if (isTransientUnavailableError(err)) return 'temporary high demand (503)';
  const status = err?.status || err?.code;
  if (status === 404 || String(err?.message || '').includes('NOT_FOUND')) {
    return 'model unavailable (404)';
  }
  const cleanMsg = String(err?.message || 'transient failure')
    .replace(/\{[\s\S]*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleanMsg || 'transient failure').slice(0, 80);
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function recordModelFailure(model: string, err: any, timedOut: boolean): void {
  const status = err?.status || err?.code;
  const msg = String(err?.message || '');
  if (isDailyQuotaExhaustedError(err)) {
    modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
    return;
  }
  if (status === 404 || msg.includes('NOT_FOUND')) {
    modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
    return;
  }
  const now = Date.now();
  const hasOtherHealthyModel = CHAT_MODEL_CHAIN.some(
    (m) => m !== model && (modelCooldownUntil.get(m) || 0) <= now
  );
  if (isQuotaExhaustedError(err) && hasOtherHealthyModel) {
    modelCooldownUntil.set(model, now + 6_000);
    return;
  }
  if ((isTransientUnavailableError(err) || timedOut) && hasOtherHealthyModel) {
    modelCooldownUntil.set(model, now + 20_000);
  }
}

function buildHealthyModelChain(candidateModels: string[]): string[] {
  const now = Date.now();
  const unique = Array.from(new Set(candidateModels));
  const active = unique.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  if (active.length > 0) return active;
  return [...unique].sort(
    (a, b) => (modelCooldownUntil.get(a) || 0) - (modelCooldownUntil.get(b) || 0)
  );
}

function buildAttemptQueue(candidateModels: string[], includeTailRetry = true): string[] {
  const now = Date.now();
  const unique = Array.from(new Set(candidateModels.filter(Boolean)));
  const healthy = unique.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const cooled = unique
    .filter((m) => (modelCooldownUntil.get(m) || 0) > now)
    .sort((a, b) => (modelCooldownUntil.get(a) || 0) - (modelCooldownUntil.get(b) || 0));
  const ordered = [...healthy, ...cooled];
  if (ordered.length === 0) return [];
  return includeTailRetry ? [...ordered, ordered[0]] : ordered;
}

// Resilient Gemini call helper: switches immediately across healthy models with exponential backoff on 503/429
async function callWithResilience<T>(
  operationName: string,
  fn: (model: string, signal: AbortSignal) => Promise<T>,
  candidateModels: string[] = CHAT_MODEL_CHAIN,
  timeoutMs: number = 35000
): Promise<{ result: T; modelUsed: string }> {
  const modelsToTry = buildAttemptQueue(candidateModels, true);
  const attemptedModels = new Set<string>();
  let lastError: any;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const model = modelsToTry[attempt];
    const now = Date.now();
    const isCooled = (modelCooldownUntil.get(model) || 0) > now;
    const hasUnattemptedHealthyLater = modelsToTry
      .slice(attempt + 1)
      .some((m) => !attemptedModels.has(m) && (modelCooldownUntil.get(m) || 0) <= now);
    if (isCooled && (attemptedModels.has(model) || hasUnattemptedHealthyLater)) {
      continue;
    }
    attemptedModels.add(model);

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
      if (!lastError || !isDailyQuotaExhaustedError(err)) {
        lastError = err;
      }
      const msg = String(err?.message || '');
      const timedOut = msg.includes('timed out') || msg.includes('aborted');
      const dailyQuotaHit = isDailyQuotaExhaustedError(err);
      const quotaHit = isQuotaExhaustedError(err);
      const transient503 = isTransientUnavailableError(err);

      if (quotaHit || transient503 || timedOut || attempt > 0) {
        if (!operationName.toLowerCase().includes('search')) {
          recordModelFailure(model, err, timedOut);
        }
      }

      const hasMoreAttempts = attempt < modelsToTry.length - 1;
      if (hasMoreAttempts) {
        console.info(
          `[GeminiResilience] ${operationName} switching from ${model} (attempt ${attempt + 1}/${modelsToTry.length}): ${formatAttemptStatusNote(err, timedOut)}`
        );
      }

      if (dailyQuotaHit && attempt + 1 < modelsToTry.length && modelsToTry[attempt + 1] === model) {
        attempt++;
      } else if (dailyQuotaHit && model !== FALLBACK_CHAT_MODEL && !modelsToTry.includes(FALLBACK_CHAT_MODEL)) {
        modelsToTry.push(FALLBACK_CHAT_MODEL);
      }

      if (attempt < modelsToTry.length - 1) {
        const delayMs =
          quotaHit || transient503
            ? Math.min(1800, Math.round(700 * Math.pow(1.75, attempt)) + Math.floor(Math.random() * 180))
            : 400;
        await sleepWithAbort(delayMs);
      }
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }
  throw lastError;
}

async function fetchVerifiedArticleMetadata(
  sourceUrl: string
): Promise<{ publisher?: string; publishedDate?: string; imageUrl?: string }> {
  const cached = getCached(articleMetaCache, sourceUrl);
  if (cached) return cached;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1100);
  try {
    const resp = await fetch(sourceUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; FaceAIResearchBot/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    const ct = resp.headers.get('content-type') || '';
    if (!resp.ok || !ct.includes('text/html')) return {};

    // Read only head chunk up to ~48KB cleanly
    const reader = resp.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder();
      while (html.length < 48000) {
        const { value, done } = await reader.read();
        if (done) break;
        html += decoder.decode(value, { stream: true });
        if (html.includes('</head>')) break;
      }
      void reader.cancel();
    } else {
      html = (await resp.text()).slice(0, 48000);
    }

    const extractMeta = (attr: string): string | undefined => {
      const re = new RegExp(
        `<meta[^>]+(?:property|name)=["']${attr}["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${attr}["']`,
        'i'
      );
      const m = html.match(re);
      return (m?.[1] || m?.[2])?.trim();
    };

    const rawImg = extractMeta('og:image') || extractMeta('twitter:image');
    let imageUrl: string | undefined;
    if (rawImg) {
      try {
        const resolved = new URL(rawImg, resp.url || sourceUrl).toString();
        if (/^https?:\/\//i.test(resolved) && !/favicon|sprite|spacer|1x1/i.test(resolved)) {
          imageUrl = resolved;
        }
      } catch {
        imageUrl = undefined;
      }
    }

    const publisher =
      extractMeta('og:site_name') ||
      new URL(resp.url || sourceUrl).hostname.replace(/^www\./i, '');
    const rawDate =
      extractMeta('article:published_time') ||
      extractMeta('publish-date') ||
      extractMeta('date');
    const publishedDate = rawDate ? rawDate.slice(0, 24) : undefined;

    const result = {
      ...(publisher ? { publisher: publisher.slice(0, 60) } : {}),
      ...(publishedDate ? { publishedDate } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    };
    setCached(articleMetaCache, sourceUrl, result, 10 * 60 * 1000);
    return result;
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

function sanitizePresentationPayload(
  raw: any,
  collectedSources: Array<{ title: string; url: string; publisher?: string; publishedDate?: string; imageUrl?: string }>,
  groundingMode: 'live-search' | 'model-knowledge' | 'none',
  groundingNotice?: string,
  verifiedImageSet?: Set<string>
) {
  if (!raw || typeof raw !== 'object') return null;

  const mergedSources: Array<{ title: string; url: string; publisher?: string; publishedDate?: string }> = [];
  const seenUrls = new Set<string>();
  const collectedUrlSet = new Set(collectedSources.map((s) => s.url.trim()));

  const isPlaceholderUrl = (url: string) =>
    /^https?:\/\/([^/]*\.)?(example\.com|example\.org|example\.net|placeholder\.com|localhost)/i.test(url);

  const addSource = (title: any, url: any, publisher?: any, publishedDate?: any, requireCollected = false) => {
    const cleanUrl = typeof url === 'string' ? url.trim() : '';
    if (!/^https?:\/\//i.test(cleanUrl) || isPlaceholderUrl(cleanUrl) || seenUrls.has(cleanUrl)) return;
    if (requireCollected && collectedSources.length === 0) return;
    seenUrls.add(cleanUrl);
    mergedSources.push({
      title: String(title || cleanUrl).trim().slice(0, 120),
      url: cleanUrl,
      ...(publisher ? { publisher: String(publisher).slice(0, 60) } : {}),
      ...(publishedDate ? { publishedDate: String(publishedDate).slice(0, 40) } : {}),
    });
  };

  for (const s of collectedSources) {
    addSource(s.title, s.url, s.publisher, s.publishedDate, false);
  }
  if (Array.isArray(raw.sources)) {
    for (const s of raw.sources) {
      if (s && typeof s === 'object') {
        // Only allow model-supplied source URLs if real grounded sources exist (no fabricated links)
        addSource(s.title, s.url, s.publisher, s.publishedDate, true);
      }
    }
  }

  const normalizeVerification = (v: any): 'verified' | 'estimate' | 'unavailable' => {
    if (v === 'verified' && mergedSources.length > 0) return 'verified';
    if (v === 'unavailable') return 'unavailable';
    if (v === 'estimate') return 'estimate';
    return mergedSources.length > 0 ? 'verified' : 'estimate';
  };

  const rawNews = Array.isArray(raw.news) ? raw.news : [];
  const news = rawNews
    .filter((n: any) => n && (n.headline || n.summary))
    .slice(0, 4)
    .map((n: any, idx: number) => {
      const candidateUrl = typeof n.url === 'string' ? n.url.trim() : '';
      const matchedSource =
        candidateUrl
          ? collectedSources.find((s) => s.url === candidateUrl)
          : collectedSources[idx];

      const validUrl =
        candidateUrl &&
        /^https?:\/\//i.test(candidateUrl) &&
        !isPlaceholderUrl(candidateUrl) &&
        (collectedUrlSet.size === 0 ? false : collectedUrlSet.has(candidateUrl) || Boolean(matchedSource))
          ? candidateUrl
          : matchedSource?.url;

      const candidateImage = typeof n.imageUrl === 'string' ? n.imageUrl.trim() : '';
      const verifiedImage =
        candidateImage &&
        /^https?:\/\//i.test(candidateImage) &&
        !isPlaceholderUrl(candidateImage) &&
        (!verifiedImageSet || verifiedImageSet.has(candidateImage))
          ? candidateImage
          : matchedSource?.imageUrl;

      return {
        id: String(n.id || `news_${idx + 1}`),
        headline: String(n.headline || 'Reported Story').slice(0, 140),
        publisher: String(n.publisher || matchedSource?.publisher || 'Briefing Summary').slice(0, 60),
        publishedDate: (n.publishedDate || matchedSource?.publishedDate)
          ? String(n.publishedDate || matchedSource?.publishedDate).slice(0, 40)
          : undefined,
        ...(validUrl ? { url: validUrl } : {}),
        ...(verifiedImage ? { imageUrl: verifiedImage } : {}),
        summary: String(n.summary || '').slice(0, 520),
        confirmedFacts: Array.isArray(n.confirmedFacts)
          ? n.confirmedFacts.slice(0, 5).map((f: any) => String(f).slice(0, 240))
          : [],
        analysisPoints: Array.isArray(n.analysisPoints)
          ? n.analysisPoints.slice(0, 3).map((a: any) => String(a).slice(0, 220))
          : undefined,
        uncertaintyNote: n.uncertaintyNote ? String(n.uncertaintyNote).slice(0, 220) : undefined,
        relatedDevelopments: Array.isArray(n.relatedDevelopments)
          ? n.relatedDevelopments.slice(0, 3).map((d: any) => String(d).slice(0, 180))
          : undefined,
      };
    });

  const validCardKinds = [
    'insight',
    'statistics',
    'comparison',
    'timeline',
    'diagram',
    'map',
    'conclusion',
    'sources',
    'concept',
    'process',
    'evidence',
    'example',
  ];
  const validExplanationKinds = [
    'concept',
    'process',
    'data',
    'comparison',
    'timeline',
    'evidence',
    'example',
    'insight',
  ];
  const validSectionTypes = [
    'context',
    'overview',
    'how_it_works',
    'mechanisms',
    'key_points',
    'visual_breakdown',
    'examples',
    'deeper_insights',
    'evidence',
    'conclusion',
  ];
  const validCardCategories = ['research', 'data', 'concept', 'comparison', 'summary', 'source'];

  const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
  const cards = rawCards
    .filter((c: any) => c && (c.title || c.summary))
    .slice(0, 6)
    .map((c: any, idx: number) => {
      const normalizedKind = validCardKinds.includes(c.kind) ? c.kind : 'insight';
      const normalizedExplanationKind = validExplanationKinds.includes(c.explanationKind)
        ? c.explanationKind
        : normalizedKind === 'statistics'
        ? 'data'
        : normalizedKind === 'diagram'
        ? 'process'
        : normalizedKind === 'conclusion'
        ? 'insight'
        : validExplanationKinds.includes(normalizedKind)
        ? normalizedKind
        : 'concept';

      const derivedCategory = validCardCategories.includes(c.cardCategory)
        ? c.cardCategory
        : normalizedKind === 'statistics'
        ? 'data'
        : normalizedKind === 'comparison'
        ? 'comparison'
        : normalizedKind === 'sources' || normalizedKind === 'evidence'
        ? 'source'
        : normalizedKind === 'conclusion'
        ? 'summary'
        : normalizedKind === 'concept' || normalizedKind === 'process'
        ? 'concept'
        : 'research';

      const processStages = Array.isArray(c.processStages)
        ? c.processStages.slice(0, 6).map((st: any, sIdx: number) => ({
            id: String(st.id || `stage_${idx}_${sIdx + 1}`),
            stepNumber: typeof st.stepNumber === 'number' ? st.stepNumber : sIdx + 1,
            title: String(st.title || `Step ${sIdx + 1}`).slice(0, 65),
            detail: String(st.detail || '').slice(0, 260),
            role: st.role ? String(st.role).slice(0, 40) : undefined,
            inputs: st.inputs ? String(st.inputs).slice(0, 100) : undefined,
            outputs: st.outputs ? String(st.outputs).slice(0, 100) : undefined,
            connectsTo: Array.isArray(st.connectsTo) ? st.connectsTo.map(String) : undefined,
          }))
        : undefined;

      return {
        id: String(c.id || `card_${idx + 1}`),
        title: String(c.title || `Finding ${idx + 1}`).slice(0, 90),
        subtitle: c.subtitle ? String(c.subtitle).slice(0, 90) : undefined,
        summary: String(c.summary || '').slice(0, 680),
        details: Array.isArray(c.details)
          ? c.details.slice(0, 5).map((d: any) => String(d).slice(0, 280))
          : undefined,
        kind: normalizedKind,
        cardCategory: derivedCategory,
        explanationKind: normalizedExplanationKind,
        sectionType: validSectionTypes.includes(c.sectionType) ? c.sectionType : undefined,
        keyPoints: Array.isArray(c.keyPoints)
          ? c.keyPoints.slice(0, 5).map((kp: any) => String(kp).slice(0, 240))
          : undefined,
        mechanismNote: c.mechanismNote ? String(c.mechanismNote).slice(0, 360) : undefined,
        deeperInsights: Array.isArray(c.deeperInsights)
          ? c.deeperInsights.slice(0, 4).map((ins: any) => String(ins).slice(0, 240))
          : undefined,
        exampleText: c.exampleText ? String(c.exampleText).slice(0, 400) : undefined,
        processStages: processStages && processStages.length > 0 ? processStages : undefined,
        connectsToCardIds: Array.isArray(c.connectsToCardIds)
          ? c.connectsToCardIds.slice(0, 3).map(String)
          : undefined,
        speechSectionIndex:
          typeof c.speechSectionIndex === 'number' ? c.speechSectionIndex : idx,
        uncertaintyNote: c.uncertaintyNote ? String(c.uncertaintyNote).slice(0, 220) : undefined,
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
      };
    });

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
        detail: d.detail ? String(d.detail).slice(0, 200) : undefined,
        inputs: d.inputs ? String(d.inputs).slice(0, 90) : undefined,
        outputs: d.outputs ? String(d.outputs).slice(0, 90) : undefined,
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

  const rawSpatialScene = SceneDataValidator.validateSpatialScene(raw.spatialScene);
  const rawKnowledgeGraph = SceneDataValidator.validateKnowledgeGraph(raw.knowledgeGraph);

  const validLayouts = ['news', 'research', 'data', 'comparison', 'explainer'];
  const layoutType = validLayouts.includes(raw.layoutType)
    ? raw.layoutType
    : news.length > 0
    ? 'news'
    : cards.some((c: any) =>
        ['concept', 'process', 'evidence', 'example'].includes(c.kind)
      )
    ? 'explainer'
    : comparison
    ? 'comparison'
    : chart && chart.data.length > 0
    ? 'data'
    : 'research';

  const availableViews: string[] = [];
  if (news.length > 0) availableViews.push('news');
  if (layoutType === 'explainer') availableViews.push('explainer');
  availableViews.push('overview');
  if (rawKnowledgeGraph && rawKnowledgeGraph.entities.length >= 2) {
    availableViews.push('knowledge_graph');
  }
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

  const requestedActiveView = String(
    raw.activeView ||
      (news.length > 0 ? 'news' : layoutType === 'explainer' ? 'explainer' : 'overview')
  );
  const activeView = availableViews.includes(requestedActiveView)
    ? requestedActiveView
    : availableViews[0];

  const validDepths = ['quick', 'standard', 'deep'];
  const explanationDepth = validDepths.includes(raw.explanationDepth)
    ? raw.explanationDepth
    : undefined;

  const explainerSections = Array.isArray(raw.explainerSections)
    ? raw.explainerSections.filter((s: any) => validSectionTypes.includes(s)).slice(0, 8)
    : undefined;

  const dataMode =
    mergedSources.length > 0
      ? 'live-search'
      : groundingMode === 'model-knowledge'
      ? 'model-knowledge'
      : 'model-knowledge';

  const notice =
    groundingNotice ||
    (mergedSources.length === 0
      ? 'Analytical explanations and figures not tied to external URLs reflect verified context or model knowledge.'
      : undefined);

  const assembledPayload = {
    id: String(raw.id || `pres_${Date.now()}`),
    title: String(raw.title || 'Spatial Intelligence Brief').slice(0, 100),
    topic: String(raw.topic || raw.title || 'Analysis').slice(0, 80),
    summary: String(raw.summary || '').slice(0, 340),
    layoutType,
    activeView,
    availableViews,
    ...(explanationDepth ? { explanationDepth } : {}),
    ...(explainerSections && explainerSections.length > 0 ? { explainerSections } : {}),
    ...(raw.sourceMode && ['research', 'document', 'concept'].includes(raw.sourceMode)
      ? { sourceMode: raw.sourceMode }
      : {}),
    ...(raw.documentName ? { documentName: String(raw.documentName).slice(0, 90) } : {}),
    ...(news.length > 0 ? { news } : {}),
    cards,
    chart: chart && chart.data.length > 0 ? chart : null,
    comparison,
    timeline,
    diagram,
    mapPoints,
    ...(rawSpatialScene ? { spatialScene: rawSpatialScene } : {}),
    ...(rawKnowledgeGraph ? { knowledgeGraph: rawKnowledgeGraph } : {}),
    sources: mergedSources,
    dataStatus: {
      mode: dataMode,
      ...(notice ? { notice } : {}),
      retrievedAt: Date.now(),
    },
    focusCardId: raw.focusCardId ? String(raw.focusCardId) : cards[0]?.id,
  };

  return SpatialIntelligenceEngine.synthesizeSpatialPresentation(assembledPayload as any);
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
  let candidate = jsonMatch ? jsonMatch[1].trim() : cleaned;

  let parsed: any = null;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        parsed = JSON.parse(candidate);
      } catch {
        parsed = null;
      }
    }
  }

  if (parsed && typeof parsed === 'object') {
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
      emotion: parsed.emotion || 'neutral',
      secondaryEmotion: parsed.secondaryEmotion || null,
      tone: parsed.tone || null,
      sentiment: parsed.sentiment || 'neutral',
      speaking_state: parsed.speaking_state ?? true,
      suggested_action: parsed.suggested_action,
      intelligence_card: parsed.intelligence_card,
      requires_confirmation: Boolean(parsed.requires_confirmation),
      pending_action: parsed.pending_action || null,
    };
  }

  let safeFallbackText = cleaned;
  if (cleaned.startsWith('{') || cleaned.startsWith('```')) {
    const partialParser = new ResponseFieldStreamParser();
    partialParser.feed(candidate);
    const extracted = partialParser.getAccumulatedResponse().trim();
    safeFallbackText = extracted || fallbackText;
  }

  return {
    response: safeFallbackText,
    mode: 'companion' as const,
    presentationAction: 'keep' as const,
    presentation: null,
    focusCardId: null,
    targetView: null,
    emotion: 'neutral',
    sentiment: 'neutral',
    speaking_state: true,
    requires_confirmation: false,
  };
}

let ttsCooldownUntil = 0;
let lastTtsCooldownLogAt = 0;

interface TtsSynthesisOutcome {
  audioBase64: string | null;
  statusCode: number;
  retryAfterMs?: number;
  voiceName: string;
}

// Generate speech audio via Gemini TTS Interactions API (gemini-3.8-flash-lite-tts on v1beta)
async function synthesizeSpeechWav(
  text: string,
  requestedVoiceName?: string,
  emotion: string = 'neutral',
  tone?: string,
  expressiveness: number = 70,
  clientSignal?: AbortSignal
): Promise<TtsSynthesisOutcome> {
  const voiceIdentity = resolveVoiceIdentity(requestedVoiceName);
  const selectedVoice = voiceIdentity.voiceName;

  if (!ttsAi || !text.trim()) {
    return { audioBase64: null, statusCode: 503, voiceName: selectedVoice };
  }

  if (clientSignal?.aborted) {
    return { audioBase64: null, statusCode: 499, voiceName: selectedVoice };
  }

  const now = Date.now();
  if (now < ttsCooldownUntil) {
    return {
      audioBase64: null,
      statusCode: 429,
      retryAfterMs: ttsCooldownUntil - now,
      voiceName: selectedVoice,
    };
  }

  const styleByEmotion: Record<string, string> = {
    calm: 'Serene, relaxed, warm, and evenly paced conversational companion',
    happy: 'Warm, friendly, cheerful, and naturally conversational companion',
    laughing: 'Bright, chuckling, warmly delighted and genuinely amused delivery',
    amused: 'Lighthearted, wryly amused, warm, with subtle smiling conversational cadence',
    playful: 'Playful, witty, lively, teasing in a friendly way with upbeat timing',
    excited: 'Upbeat, genuinely enthusiastic, bright, and energized companion',
    curious: 'Engaged, inquisitive, warm, and naturally conversational',
    surprised: 'Lively, expressive, candid, and genuinely surprised yet warm',
    shocked: 'Startled, candid, wide-eyed amazement with brisk reactive inflection',
    thinking: 'Thoughtful, reflective, calm, and unhurried conversational pace',
    confused: 'Gentle, candid, slightly puzzled, yet friendly and inquisitive',
    concerned: 'Gentle, empathetic, grounded, supportive, and reassuring without melodrama',
    sad: 'Soft, tender, subdued empathy with caring and unhurried warmth',
    crying: 'Quiet, deeply sympathetic, gentle, and reassuring conversational voice',
    angry: 'Firm, intense, candid yet controlled and articulate delivery',
    sleepy: 'Soft, cozy, gentle, unhurried late-evening conversational cadence',
    embarrassed: 'Warm, shyly amused, slightly bashful yet friendly conversational cadence',
    focused: 'Clear, steady, articulate, and engaging presenter',
    listening: 'Warm, attentive, and natural',
    speaking: 'Natural, expressive, relaxed human-like conversational rhythm',
    neutral: 'Calm, pleasant, clear, and natural',
    idle: 'Calm, pleasant, and natural',
  };

  const toneSuffix: Record<string, string> = {
    playful: 'with light playful wit and natural comedic timing',
    witty: 'with dry, clever wit and crisp casual phrasing',
    amused: 'with gentle humor and subtle warmth',
    warm: 'with genuine friendly warmth',
    curious: 'with sincere curiosity and lifted inflection',
    excited: 'with bright, sincere energy',
    surprised: 'with spontaneous candid surprise',
    concerned: 'with calm empathy and sincere care',
    thoughtful: 'with reflective, unhurried pacing',
    focused: 'with clear, steady articulation',
    explaining: 'explaining clearly and engagingly step-by-step',
    casual: 'with relaxed everyday cadence',
  };

  const speakingCtx = resolveSpeakingContext(
    emotion as CompanionEmotion,
    tone as CompanionDeliveryTone
  );
  const ctxRule = voiceIdentity.modeProsody[speakingCtx];
  const expr = Math.max(0, Math.min(100, Number.isFinite(expressiveness) ? expressiveness : 70));
  const baseStyle =
    expr <= 22
      ? 'Composed, even, understated, clear neutral delivery'
      : styleByEmotion[emotion] || ctxRule?.styleHint || styleByEmotion.neutral;
  const mod = expr > 22 && tone && toneSuffix[tone] ? `, ${toneSuffix[tone]}` : '';
  const exprMod = expr >= 78 ? ', with vivid expressive vocal dynamics' : '';

  const abortController = new AbortController();
  let timedOut = false;
  let clientDisconnected = false;

  const onClientAbort = () => {
    clientDisconnected = true;
    abortController.abort();
  };
  if (clientSignal) {
    if (clientSignal.aborted) {
      return { audioBase64: null, statusCode: 499, voiceName: selectedVoice };
    }
    clientSignal.addEventListener('abort', onClientAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, 11_000);

  try {
    const interaction = await ttsAi.interactions.create(
      {
        model: TTS_MODEL,
        input: [
          {
            type: 'text',
            text: text.slice(0, 1200),
            annotations: [
              {
                type: 'speech_metadata',
                style: `${baseStyle}${mod}${exprMod}`,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      },
      { signal: abortController.signal, maxRetries: 0 } as any
    );

    const base64Audio = interaction.output_audio?.data || null;
    return {
      audioBase64: base64Audio,
      statusCode: base64Audio ? 200 : 503,
      voiceName: selectedVoice,
    };
  } catch (err: any) {
    if (clientDisconnected || clientSignal?.aborted) {
      return {
        audioBase64: null,
        statusCode: 499,
        voiceName: selectedVoice,
      };
    }

    const msg = String(err?.message || err);
    const isDailyQuota = isDailyQuotaExhaustedError(err);
    const isQuota = isQuotaExhaustedError(err);
    const isAbortOrTimeout =
      timedOut || err?.name === 'AbortError' || msg.includes('AbortError') || msg.includes('aborted');

    const cooldownMs = isDailyQuota
      ? 10 * 60 * 1000
      : isQuota
      ? 3 * 60 * 1000
      : isAbortOrTimeout
      ? 60_000
      : 30_000;

    ttsCooldownUntil = Date.now() + cooldownMs;
    if (Date.now() - lastTtsCooldownLogAt > 30_000) {
      lastTtsCooldownLogAt = Date.now();
      console.info(
        `[TTS] Switching to consistent browser fallback for ${Math.round(cooldownMs / 1000)}s (${
          isDailyQuota
            ? 'daily quota reached'
            : isQuota
            ? 'rate limit reached'
            : isAbortOrTimeout
            ? 'upstream timeout'
            : 'service unavailable'
        }).`
      );
    }

    return {
      audioBase64: null,
      statusCode: isQuota ? 429 : 503,
      retryAfterMs: cooldownMs,
      voiceName: selectedVoice,
    };
  } finally {
    clearTimeout(timeoutId);
    if (clientSignal) {
      clientSignal.removeEventListener('abort', onClientAbort);
    }
  }
}

let searchGroundingCooldownUntil = 0;

// Mastra Tool Definitions (Single Source of Truth for Agent Capabilities)
const researchWebTool = createTool({
  id: 'researchWeb',
  description: 'Research real-world topics, news, technology, or facts using Gemini Search Grounding.',
  inputSchema: z.object({
    query: z.string().describe('The specific topic or question to research.'),
  }),
  execute: async (inputData) => {
    if (!ai) return { error: 'Gemini API not initialized' };
    const cacheKey = inputData.query.trim().toLowerCase().replace(/\s+/g, ' ');
    const cached = getCached(researchCache, cacheKey);
    if (cached) return { ...cached, cached: true };

    if (Date.now() < searchGroundingCooldownUntil) {
      return {
        query: inputData.query,
        groundingMode: 'model-knowledge',
        notice: 'Live Google Search grounding is temporarily on quota cooldown; synthesized using Gemini knowledge.',
        summary: '',
        sources: [],
      };
    }

    try {
      const searchAbort = new AbortController();
      const searchTimer = setTimeout(() => searchAbort.abort(), 8000);
      const searchModel = buildHealthyModelChain(FAST_MODEL_CHAIN)[0] || FAST_MODEL_CHAIN[0];
      let searchResp: GenerateContentResponse;
      try {
        searchResp = await ai.models.generateContent({
          model: searchModel,
          contents: inputData.query,
          config: {
            abortSignal: searchAbort.signal,
            tools: [{ googleSearch: {} }],
            ...(searchModel.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });
      } finally {
        clearTimeout(searchTimer);
      }
      const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = chunks
        .map((c: any) => (c.web ? { title: c.web.title, url: c.web.uri } : null))
        .filter(Boolean)
        .slice(0, 4);
      const payload = {
        query: inputData.query,
        groundingMode: 'google-search',
        summary: searchResp.text || 'Search completed.',
        sources,
      };
      setCached(researchCache, cacheKey, payload, 3 * 60 * 1000);
      return payload;
    } catch (searchErr: any) {
      if (isQuotaExhaustedError(searchErr)) {
        searchGroundingCooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      // Return directly without issuing a duplicate fallback generateContent request so main stream handles synthesis in a single call
      const fallbackPayload = {
        query: inputData.query,
        groundingMode: 'model-knowledge',
        notice: 'Live Google Search grounding unavailable on current quota; synthesized using Gemini knowledge.',
        summary: '',
        sources: [],
      };
      setCached(researchCache, cacheKey, fallbackPayload, 90 * 1000);
      return fallbackPayload;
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
      voiceName,
      attachment = null,
      intentHint = null,
      presentationContext = null,
      explainerMode = false,
      explanationDepth = 'standard',
      personalityContext = null,
    } = req.body;
    const resolvedVoiceName = resolveVoiceIdentity(voiceName).voiceName;
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const activePresentationContext =
      presentationContext && typeof presentationContext === 'object' ? presentationContext : null;
    const clientIntent = intentHint && typeof intentHint === 'object' ? intentHint : null;
    const effectiveDepth =
      clientIntent?.requestedDepth ||
      explanationDepth ||
      activePresentationContext?.explanationDepth ||
      'standard';
    const personalityDirectives =
      CompanionPersonalityEngine.buildServerPersonalityPrompt(personalityContext);

    const systemInstruction = `You are FACE AI, a realistic 3D robotic personal companion with an Intelligent Visual Explainer & Spatial Research Presentation Environment.
${personalityDirectives}

You automatically transition between two experiences:

1. "companion" MODE (Close-Up 3D Face):
   - Use ONLY for greetings, casual dialogue, jokes, personal check-ins, and explicit close/dismissal commands.
   - Set "mode": "companion" and "presentation": null. Keep spoken reply natural, varied, and engaging (1–3 sentences, zero clichés), and set "emotion" accurately from ["neutral","calm","happy","laughing","amused","playful","surprised","shocked","curious","thinking","confused","concerned","sad","crying","angry","sleepy","embarrassed","excited","focused"].

2. "intelligence" MODE (Full-Body Pulled-Back 3D Presenter):
   - Use whenever structured visual presentation helps, INCLUDING the INTELLIGENT EXPLAINER ("layoutType": "explainer", "activeView": "explainer"), News ("news"), Data ("data"), Comparison ("comparison"), or Research ("research").
   - When Intent Hint has "isExplainerRequest": true OR "explainerMode" is true OR an attachment is provided:
     * Deliver a genuinely deeper, educational teaching experience — NOT a shallow 2-sentence summary!
     * Set "mode": "intelligence", "layoutType": "explainer", "activeView": "explainer", "explanationDepth": "${effectiveDepth}".
     * Choose ONLY the pedagogical "explainerSections" that serve this topic (adapt, never pad artificially) from: ["context", "overview", "how_it_works", "mechanisms", "visual_breakdown", "examples", "deeper_insights", "evidence", "conclusion"].
     * Adapt richness & spoken depth strictly to "${effectiveDepth}":
       - "quick": 2–3 crisp high-clarity cards (Foundation concept + Key mechanism/Example). Spoken "response": 2–3 clear sentences.
       - "standard": 4 focused interactive cards (Foundation/Concept, Step-by-step Process, Underlying Mechanism & Example, Synthesis/Insight) + interactive "diagram" (3–4 connected stages) OR "chart"/"comparison" when genuinely clarifying. Spoken "response": 4–6 clear teaching sentences synchronized to cards.
       - "deep": 5–6 deep structured interactive cards covering Context & Foundation, Step-by-Step Breakdown ("processStages"), Underlying Causal Mechanisms ("why not just what" via "mechanismNote"), Quantitative/Comparative Evidence ("chart" or "comparison"), Concrete Real-World Example ("exampleText"), and Deeper Insights/Trade-offs/Limitations ("deeperInsights") + connected "diagram" (4–5 stages with inputs/outputs). Spoken "response": 6–10 well-paced, crystal-clear spoken teaching sentences walking step-by-step through the topic!
     * Assign "cardCategory": "research" | "data" | "concept" | "comparison" | "summary" | "source" and "connectsToCardIds" so 3D cards link meaningfully in space.
     * On "process" cards, include "processStages" ([{ "id": "s1", "stepNumber": 1, "title": "...", "detail": "...", "inputs": "...", "outputs": "..." }]).
     * Include "keyPoints" (2–4 crisp bullets), "mechanismNote" (why the mechanism works), "deeperInsights" (edge cases/trade-offs), and "exampleText" where helpful, plus "speechSectionIndex" (0, 1, 2...) matching the spoken sentence order.
     * If explaining an attached file/image, set "sourceMode": "document" and "documentName" to the filename, and ground every point directly in the attachment content.
   - For "news": Populate "news" (1–4 real articles from [SOURCES]) + concise cards. NEVER fabricate URLs, headlines, dates, or images.
   - STRICT HONESTY RULE: Never fabricate facts, statistics, headlines, dates, URLs, or image URLs (NEVER output example.com or placeholder URLs). Mark figures "verified" ONLY when grounded by retrieved researchWeb sources or user attachment; otherwise mark "estimate".
   - Structure "response" cleanly sentence-by-sentence matching card "speechSectionIndex" order so voice, active card highlights, and 3D robot gestures stay synchronized!

3. FOLLOW-UPS & DEPTH SHIFTS:
   - Active Presentation Context: ${JSON.stringify(activePresentationContext || { currentMode: 'companion' })}
   - Client Intent Hint: ${JSON.stringify(clientIntent || {})}
   - Explainer Mode Active: ${Boolean(explainerMode)}, Depth: ${effectiveDepth}

IMPORTANT OUTPUT FORMAT:
Return ONLY valid JSON:
{
  "response": "Natural spoken presenter/companion response (1-3 sentences for companion, 4-10 structured teaching sentences for Explainer depending on depth).",
  "mode": "companion | intelligence",
  "presentationAction": "open | update | close | focus_card | switch_view | keep",
  "targetView": "explainer | overview | news | statistics | comparison | timeline | diagram | map | sources (optional)",
  "focusCardId": "card or news id to highlight (optional)",
  "presentation": {
    "title": "Presentation title",
    "topic": "Short topic label",
    "summary": "1-2 sentence executive synthesis",
    "layoutType": "explainer | news | research | data | comparison",
    "activeView": "explainer | overview | news | statistics | comparison | timeline | diagram | map | sources",
    "explanationDepth": "quick | standard | deep",
    "explainerSections": ["context", "overview", "how_it_works", "mechanisms", "visual_breakdown", "examples", "deeper_insights", "conclusion"],
    "sourceMode": "research | document | concept",
    "documentName": "optional filename",
    "news": [],
    "cards": [
      {
        "id": "card_1",
        "title": "Card title",
        "subtitle": "Concise kicker",
        "summary": "Clear explanation (2-3 crisp sentences)",
        "kind": "concept | process | insight | statistics | comparison | timeline | diagram | evidence | example | conclusion",
        "cardCategory": "research | data | concept | comparison | summary | source",
        "explanationKind": "concept | process | data | comparison | timeline | evidence | example | insight",
        "sectionType": "context | overview | how_it_works | mechanisms | key_points | visual_breakdown | examples | deeper_insights | evidence | conclusion",
        "keyPoints": ["Key point 1", "Key point 2"],
        "mechanismNote": "Why this works underneath the surface",
        "deeperInsights": ["Important nuance, trade-off, or limitation"],
        "exampleText": "Optional concrete real-world example",
        "processStages": [{ "id": "st_1", "stepNumber": 1, "title": "Stage title", "detail": "What happens", "inputs": "Input", "outputs": "Output" }],
        "connectsToCardIds": ["card_2"],
        "details": ["Supporting detail 1"],
        "speechSectionIndex": 0,
        "verification": "verified | estimate | unavailable",
        "spatialSlot": "left | right | top-left | top-right | bottom",
        "metrics": [{ "label": "Metric", "value": "42%", "unit": "share", "delta": "+4%", "status": "verified | estimate", "sourceIndex": 0 }]
      }
    ],
    "chart": null,
    "comparison": null,
    "timeline": null,
    "diagram": [{ "id": "node_1", "label": "Stage 1", "role": "Input", "detail": "Mechanism detail", "inputs": "Raw signal", "outputs": "Encoded vector", "connectsTo": ["node_2"] }],
    "mapPoints": null,
    "spatialScene": {
      "communicationMethod": "conversation | info_cards | interactive_diagram | knowledge_graph | 3d_model | data_visualization | simulation | guided_presentation | step_demonstration",
      "templateId": "electric_vehicle | solar_system_gravity | pendulum_mechanics | wave_interference | harmonic_surface | neural_pipeline | molecular_helix | strategy_equilibrium | timeline_chain | concept_cluster",
      "domain": "physics | math | business | technology | biology | research | general",
      "title": "Scene title",
      "components": [{ "id": "comp_1", "name": "Component name", "role": "Role", "description": "How it participates in the system", "partKey": "comp_1", "connectsTo": ["comp_2"] }]
    },
    "knowledgeGraph": {
      "title": "Concept & Relationship Graph",
      "entities": [{ "id": "e1", "name": "Entity", "description": "What it is", "category": "Concept", "relatedIds": ["e2"], "associatedObjectId": "comp_1" }],
      "relations": [{ "id": "r1", "fromId": "e1", "toId": "e2", "label": "drives", "mechanism": "How e1 affects e2" }]
    },
    "sources": [{ "title": "Source title", "url": "https://...", "publisher": "Publisher", "publishedDate": "Date" }]
  }
}
Set "presentation": null whenever "mode" is "companion".
Select "spatialScene.templateId" accurately for physical/engineering/scientific topics (for example "electric_vehicle" when explaining electric vehicles/EV drivetrains with battery/inverter/motor/drivetrain components, "solar_system_gravity" for orbital/gravity mechanics, "wave_interference" or "harmonic_surface" for wave/math topics, "neural_pipeline" for software/AI architecture, "molecular_helix" for biology/genetics). Populate "knowledgeGraph" strictly with verified entities and relationships present in this response, and set "associatedObjectId" to the matching "spatialScene.components[].id" whenever a concept corresponds to a 3D component—never fabricate sources or URLs.

User Profile: ${JSON.stringify(userContext?.profile || {})}
Saved Memories: ${JSON.stringify(userContext?.memories || [])}`;

    const history = messages.slice(0, -1).map((m: any) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.content || '') }],
    }));
    const lastMessage = String(messages[messages.length - 1]?.content || '');

    // Fast path for lightweight companion dialogue without tools/attachments/explainer
    if (
      isSimpleFastCompanionTurn(
        lastMessage,
        clientIntent,
        attachment,
        activePresentationContext,
        Boolean(explainerMode)
      )
    ) {
      const fastPrompt = `${personalityDirectives}
Return ONLY raw valid JSON (no markdown fences) with "response" as the FIRST key:
{"response":"Natural 1-3 sentence spoken reply without markdown.","emotion":"neutral|calm|happy|laughing|amused|playful|surprised|shocked|curious|thinking|confused|concerned|sad|crying|angry|sleepy|embarrassed|excited|focused","secondaryEmotion":"optional emotion or null","tone":"warm|playful|curious|amused|excited|surprised|thoughtful|concerned|focused|casual|witty"}`;
      const { result: fastResp, modelUsed } = await callWithResilience(
        'fastCompanionMessage',
        (model, abortSignal) =>
          ai.models.generateContent({
            model,
            contents: [...history, { role: 'user', parts: [{ text: lastMessage }] }],
            config: {
              abortSignal,
              systemInstruction: fastPrompt,
              ...(model.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          }),
        FAST_MODEL_CHAIN,
        9000
      );

      const parsedFast = parseCompanionFastOutput(fastResp.text || '', lastMessage);
      const responseText = parsedFast.response || "I'm right here — what's on your mind?";
      let audioBase64: string | null = null;
      if (includeAudio) {
        const ttsOutcome = await synthesizeSpeechWav(
          responseText,
          resolvedVoiceName,
          parsedFast.cue.primary,
          parsedFast.cue.deliveryTone
        );
        audioBase64 = ttsOutcome.audioBase64;
      }

      return res.json({
        response: responseText,
        mode: 'companion',
        presentationAction: 'keep',
        presentation: null,
        focusCardId: null,
        targetView: null,
        emotion: parsedFast.cue.primary,
        secondaryEmotion: parsedFast.cue.secondary || null,
        deliveryTone: parsedFast.cue.deliveryTone || 'warm',
        sentiment: 'neutral',
        speaking_state: true,
        requires_confirmation: false,
        modelUsed,
        toolCalls: [],
        memoryMutations: [],
        taskMutations: [],
        researchSources: [],
        tasks: getUserTasks(userKey),
        audioBase64,
      });
    }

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
    let collectedResearchSources: Array<{
      title: string;
      url: string;
      publisher?: string;
      publishedDate?: string;
      imageUrl?: string;
    }> = [];
    const verifiedImageSet = new Set<string>();
    let researchGroundingMode: 'live-search' | 'model-knowledge' | 'none' = 'none';
    let researchGroundingNotice: string | undefined;

    // Proactively gather real-world search grounding before composing spatial intelligence / news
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

          if (
            (clientIntent?.preferredLayout === 'news' || clientIntent?.requestedView === 'news') &&
            collectedResearchSources.length > 0
          ) {
            const enriched = await Promise.all(
              collectedResearchSources.slice(0, 3).map(async (src) => {
                const meta = await fetchVerifiedArticleMetadata(src.url);
                if (meta.imageUrl) verifiedImageSet.add(meta.imageUrl);
                return { ...src, ...meta };
              })
            );
            collectedResearchSources = [
              ...enriched,
              ...collectedResearchSources.slice(3),
            ];
          }

          toolCallsLog.push({ tool: 'researchWeb', args: { query: lastMessage }, status: 'completed', result: preResearch });
          const summaryBlock = String((preResearch as any).summary || '').slice(0, 2600);
          const sourceLines = collectedResearchSources
            .map(
              (s, idx) =>
                `[${idx}] ${s.title} — ${s.url}${s.publisher ? ` (Publisher: ${s.publisher})` : ''}${s.publishedDate ? ` (Date: ${s.publishedDate})` : ''}${s.imageUrl ? ` (VerifiedImage: ${s.imageUrl})` : ''}`
            )
            .join('\n');
          outgoingMessage = `${lastMessage}\n\n[RETRIEVED REAL-WORLD RESEARCH (${researchGroundingMode})]\n${summaryBlock}${sourceLines ? `\n\n[SOURCES]\n${sourceLines}` : ''}`;
        }
      } catch (preErr: any) {
        console.warn('[AgentLifecycle] Pre-research unavailable:', preErr?.message || preErr);
        researchGroundingNotice = 'Live web search was temporarily unavailable; analytical estimates are labeled accordingly.';
      }
    }

    const activeModelChain =
      clientIntent?.recommendedMode === 'intelligence' && !clientIntent?.requiresRealWorldResearch
        ? FAST_MODEL_CHAIN
        : clientIntent?.requiresRealWorldResearch && collectedResearchSources.length > 0
        ? FAST_MODEL_CHAIN
        : CHAT_MODEL_CHAIN;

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
                  FAST_MODEL_CHAIN,
                  14000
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
      activeModelChain,
      28000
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
            researchGroundingNotice,
            verifiedImageSet.size > 0 ? verifiedImageSet : undefined
          )
        : null;

    if (parsed.mode === 'intelligence' && !sanitizedPresentation && parsed.presentationAction === 'open') {
      parsed.mode = 'companion';
      parsed.presentationAction = 'keep';
    }

    // Optional inline TTS generation so voice replies immediately
    let audioBase64: string | null = null;
    if (includeAudio && parsed.response) {
      const ttsOutcome = await synthesizeSpeechWav(
        parsed.response,
        resolvedVoiceName,
        parsed.emotion,
        (parsed as any).tone || undefined
      );
      audioBase64 = ttsOutcome.audioBase64;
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

// Low-latency Server-Sent Events (SSE) streaming endpoint for sub-second first response & sentence-level voice start
app.post('/api/assistant/stream', async (req, res) => {
  const startedAt = Date.now();
  const userKey = req.body?.userId || req.body?.userContext?.profile?.email || 'guest';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const emit = (event: Record<string, any>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    const {
      messages,
      userContext,
      attachment = null,
      intentHint = null,
      presentationContext = null,
      explainerMode = false,
      explanationDepth = 'standard',
      personalityContext = null,
    } = req.body || {};

    if (!ai) {
      emit({ type: 'error', error: 'Gemini API key is not configured on the server.' });
      return res.end();
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      emit({ type: 'error', error: 'Messages array is required.' });
      return res.end();
    }

    const activePresentationContext =
      presentationContext && typeof presentationContext === 'object' ? presentationContext : null;
    const clientIntent = intentHint && typeof intentHint === 'object' ? intentHint : null;
    const effectiveDepth =
      clientIntent?.requestedDepth ||
      explanationDepth ||
      activePresentationContext?.explanationDepth ||
      'standard';
    const personalityDirectives =
      CompanionPersonalityEngine.buildServerPersonalityPrompt(personalityContext);
    const isExplainerTurn =
      clientIntent?.recommendedMode !== 'companion' &&
      Boolean(
        clientIntent?.isExplainerRequest ||
          explainerMode ||
          activePresentationContext?.explainerActive ||
          attachment
      );
    const history = messages.slice(0, -1).map((m: any) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.content || '') }],
    }));
    const lastMessage = String(messages[messages.length - 1]?.content || '');

    const emitSentencesFrom = (
      textDelta: string,
      sentenceBuf: { text: string; count: number }
    ) => {
      sentenceBuf.text += textDelta;
      // Split cleanly at natural sentence boundaries including quotes/closing parens
      let match: RegExpMatchArray | null;
      while ((match = sentenceBuf.text.match(/^([\s\S]{14,}?[.!?]+["'”’)\]]*)(?=\s+|$)/))) {
        const sentence = match[1].trim();
        sentenceBuf.text = sentenceBuf.text.slice(match[0].length);
        if (sentence) {
          const idx = sentenceBuf.count++;
          const sentenceCue = EmotionContextInterpreter.interpret({
            faceState: 'speaking',
            userText: lastMessage,
            assistantText: sentence,
            isSpeaking: true,
            isExplainer: isExplainerTurn,
          });
          emit({
            type: 'sentence_ready',
            sentence,
            index: idx,
            companionCue: sentenceCue,
            elapsedMs: Date.now() - startedAt,
          });
        }
      }
    };

    // =========================================================================
    // PATH A: ULTRA-FAST COMPANION STREAM (Personality + instant first-sentence TTS)
    // =========================================================================
    if (
      isSimpleFastCompanionTurn(
        lastMessage,
        clientIntent,
        attachment,
        activePresentationContext,
        Boolean(explainerMode)
      )
    ) {
      emit({ type: 'ack', tier: 'fast-companion', elapsedMs: Date.now() - startedAt });
      const fastPrompt = `${personalityDirectives}
Return ONLY raw valid JSON (no markdown fences) with "response" as the FIRST key so speech begins immediately:
{"response":"Natural 1-3 sentence spoken reply without markdown.","emotion":"neutral|calm|happy|laughing|amused|playful|surprised|shocked|curious|thinking|confused|concerned|sad|crying|angry|sleepy|embarrassed|excited|focused","secondaryEmotion":"optional emotion or null","tone":"warm|playful|curious|amused|excited|surprised|thoughtful|concerned|focused|casual|witty"}`;

      const sentenceBuf = { text: '', count: 0 };
      let rawFastText = '';
      let emittedFastText = '';
      let modelUsed = FAST_MODEL_CHAIN[0];
      let lastFastErr: any = null;

      const fastAttempts = buildAttemptQueue(FAST_MODEL_CHAIN, true);
      const attemptedFastModels = new Set<string>();

      let prevFastTimedOut = false;

      for (let i = 0; i < fastAttempts.length; i++) {
        const candidate = fastAttempts[i];
        if (clientClosed || abortController.signal.aborted) break;
        const now = Date.now();
        const isCooled = (modelCooldownUntil.get(candidate) || 0) > now;
        const hasUnattemptedHealthyLater = fastAttempts
          .slice(i + 1)
          .some((m) => !attemptedFastModels.has(m) && (modelCooldownUntil.get(m) || 0) <= now);
        if (isCooled && (attemptedFastModels.has(candidate) || hasUnattemptedHealthyLater)) {
          continue;
        }
        attemptedFastModels.add(candidate);

        const innerAbort = new AbortController();
        const initialWaitMs = 14000;
        const chunkStallMs = 10000;
        const maxAttemptMs = 24000;
        let stallTimer: ReturnType<typeof setTimeout> | undefined;
        const armStallTimer = (ms: number) => {
          if (stallTimer !== undefined) clearTimeout(stallTimer);
          stallTimer = setTimeout(() => innerAbort.abort(), ms);
        };
        armStallTimer(initialWaitMs);
        const hardCapTimer = setTimeout(() => innerAbort.abort(), maxAttemptMs);
        const onOuterAbort = () => innerAbort.abort();
        abortController.signal.addEventListener('abort', onOuterAbort);
        const allowEmitFast = !emittedFastText.trim();
        const extractor = new CompanionFastStreamExtractor();
        const useUnary = i > 0 && prevFastTimedOut;

        try {
          if (useUnary) {
            const unaryResp = await ai.models.generateContent({
              model: candidate,
              contents: [...history, { role: 'user', parts: [{ text: lastMessage }] }],
              config: {
                abortSignal: innerAbort.signal,
                systemInstruction: fastPrompt,
                responseMimeType: 'application/json',
                ...(candidate.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              },
            });
            const rawText = (unaryResp.text || '').trim();
            if (rawText) {
              rawFastText = rawText;
              const parsedFast = parseCompanionFastOutput(rawText, lastMessage);
              if (parsedFast.response && allowEmitFast) {
                emittedFastText = parsedFast.response;
                emit({ type: 'companion_cue', cue: parsedFast.cue, elapsedMs: Date.now() - startedAt });
                emit({ type: 'text_delta', delta: parsedFast.response, elapsedMs: Date.now() - startedAt });
                emitSentencesFrom(parsedFast.response, sentenceBuf);
              }
            }
          } else {
            const stream = await ai.models.generateContentStream({
              model: candidate,
              contents: [...history, { role: 'user', parts: [{ text: lastMessage }] }],
              config: {
                abortSignal: innerAbort.signal,
                systemInstruction: fastPrompt,
                responseMimeType: 'application/json',
                ...(candidate.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              },
            });

            for await (const chunk of stream) {
              armStallTimer(chunkStallMs);
              const rawDelta = chunk.text || '';
              if (rawDelta) {
                rawFastText += rawDelta;
                const spokenDelta = extractor.feed(rawDelta);
                if (spokenDelta && allowEmitFast) {
                  emittedFastText += spokenDelta;
                  emit({ type: 'text_delta', delta: spokenDelta, elapsedMs: Date.now() - startedAt });
                  emitSentencesFrom(spokenDelta, sentenceBuf);
                }
              }
            }
          }
          modelUsed = candidate;
          modelCooldownUntil.delete(candidate);
          if (stallTimer !== undefined) clearTimeout(stallTimer);
          clearTimeout(hardCapTimer);
          abortController.signal.removeEventListener('abort', onOuterAbort);
          if (rawFastText.trim()) break;
        } catch (err: any) {
          if (stallTimer !== undefined) clearTimeout(stallTimer);
          clearTimeout(hardCapTimer);
          abortController.signal.removeEventListener('abort', onOuterAbort);
          if (clientClosed || abortController.signal.aborted) break;

          if (!lastFastErr || !isDailyQuotaExhaustedError(err)) {
            lastFastErr = err;
          }
          const msg = String(err?.message || err);
          const timedOut = msg.includes('timed out') || msg.includes('aborted');
          prevFastTimedOut = timedOut;
          const dailyQuotaHit = isDailyQuotaExhaustedError(err);
          const quotaHit = isQuotaExhaustedError(err);
          const transient503 = isTransientUnavailableError(err);
          recordModelFailure(candidate, err, timedOut);
          if (i < fastAttempts.length - 1) {
            console.info(
              `[StreamFast] ${candidate} retrying on fallback (${formatAttemptStatusNote(err, timedOut)})`
            );
          }
          rawFastText = '';
          if (dailyQuotaHit && candidate !== FALLBACK_CHAT_MODEL && !fastAttempts.includes(FALLBACK_CHAT_MODEL)) {
            fastAttempts.push(FALLBACK_CHAT_MODEL);
          }
          if (i < fastAttempts.length - 1) {
            const delayMs =
              quotaHit || transient503
                ? Math.min(1600, Math.round(650 * Math.pow(1.7, i)) + Math.floor(Math.random() * 150))
                : 300;
            await sleepWithAbort(delayMs, abortController.signal);
          }
        }
      }

      if (!rawFastText.trim() && lastFastErr && !clientClosed) {
        const errText = String(lastFastErr?.message || lastFastErr);
        const isHighDemand = errText.includes('503') || errText.includes('UNAVAILABLE') || errText.includes('high demand');
        const msg = isQuotaExhaustedError(lastFastErr)
          ? 'Gemini API request quota has been reached for now. Please retry shortly or select a billing-enabled key in Settings > Secrets.'
          : isHighDemand
          ? 'The AI model is experiencing temporary high demand right now. Please try again in a moment.'
          : 'The assistant is temporarily busy. Please try again in a moment.';
        emit({ type: 'error', error: msg });
        return res.end();
      }

      const parsedFinal = parseCompanionFastOutput(rawFastText, lastMessage);
      const finalResponse = parsedFinal.response || emittedFastText.trim();
      emit({
        type: 'companion_cue',
        cue: parsedFinal.cue,
        elapsedMs: Date.now() - startedAt,
      });

      if (sentenceBuf.text.trim()) {
        emit({
          type: 'sentence_ready',
          sentence: sentenceBuf.text.trim(),
          index: sentenceBuf.count++,
          companionCue: parsedFinal.cue,
          elapsedMs: Date.now() - startedAt,
        });
      }

      emit({
        type: 'done',
        response: finalResponse,
        mode: 'companion',
        presentationAction: 'keep',
        presentation: null,
        focusCardId: null,
        targetView: null,
        emotion: parsedFinal.cue.primary,
        secondaryEmotion: parsedFinal.cue.secondary || null,
        deliveryTone: parsedFinal.cue.deliveryTone || 'warm',
        companionCue: parsedFinal.cue,
        modelUsed,
        latencyMs: Date.now() - startedAt,
      });
      return res.end();
    }

    // =========================================================================
    // PATH B: PROGRESSIVE GROUNDED INTELLIGENCE / NEWS / TOOL STREAM
    // =========================================================================
    emit({ type: 'ack', tier: 'intelligence', elapsedMs: Date.now() - startedAt });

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

    let collectedResearchSources: Array<{
      title: string;
      url: string;
      publisher?: string;
      publishedDate?: string;
      imageUrl?: string;
    }> = [];
    const verifiedImageSet = new Set<string>();
    let researchGroundingMode: 'live-search' | 'model-knowledge' | 'none' = 'none';
    let researchGroundingNotice: string | undefined;
    let pendingMetaPromise: Promise<Array<{ url: string; publisher?: string; publishedDate?: string; imageUrl?: string }>> | null = null;

    if (clientIntent?.requiresRealWorldResearch && typeof outgoingMessage === 'string' && lastMessage.trim()) {
      emit({ type: 'status', phase: 'searching', message: 'Searching live sources' });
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

          emit({
            type: 'sources_preview',
            sources: collectedResearchSources,
            groundingMode: researchGroundingMode,
            elapsedMs: Date.now() - startedAt,
          });

          // Launch verified OpenGraph metadata fetch in parallel (never blocks response stream > 550ms)
          if (
            (clientIntent?.preferredLayout === 'news' || clientIntent?.requestedView === 'news') &&
            collectedResearchSources.length > 0
          ) {
            pendingMetaPromise = Promise.all(
              collectedResearchSources.slice(0, 3).map(async (src) => {
                const meta = await fetchVerifiedArticleMetadata(src.url);
                if (meta.imageUrl) verifiedImageSet.add(meta.imageUrl);
                return { url: src.url, ...meta };
              })
            );
            const fastEnrich = await Promise.race([
              pendingMetaPromise,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 550)),
            ]);
            if (fastEnrich) {
              collectedResearchSources = collectedResearchSources.map((src) => {
                const hit = fastEnrich.find((m) => m.url === src.url);
                return hit ? { ...src, ...hit } : src;
              });
            }
          }

          const summaryBlock = String((preResearch as any).summary || '').slice(0, 2600);
          const sourceLines = collectedResearchSources
            .map(
              (s, idx) =>
                `[${idx}] ${s.title} — ${s.url}${s.publisher ? ` (Publisher: ${s.publisher})` : ''}${s.publishedDate ? ` (Date: ${s.publishedDate})` : ''}${s.imageUrl ? ` (VerifiedImage: ${s.imageUrl})` : ''}`
            )
            .join('\n');
          outgoingMessage = `${lastMessage}\n\n[RETRIEVED REAL-WORLD RESEARCH (${researchGroundingMode})]\n${summaryBlock}${sourceLines ? `\n\n[SOURCES]\n${sourceLines}` : ''}`;
        }
      } catch (preErr: any) {
        console.warn('[StreamResearch] Pre-research fallback:', preErr?.message || preErr);
        researchGroundingNotice = 'Live web search was temporarily unavailable; analytical estimates are labeled accordingly.';
      }
      if (researchGroundingMode === 'model-knowledge') {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    emit({ type: 'status', phase: 'composing', message: 'Preparing response' });

    const streamInstruction = `You are FACE AI, a 3D companion and presenter with an Intelligent Visual Explainer & Spatial Research Stage.
${personalityDirectives}
Return ONLY raw valid JSON (no markdown fences, no commentary). Put "response" as the FIRST JSON key.
If Intent Hint has "recommendedMode": "intelligence" or Explainer Active is true, ALWAYS output "mode": "intelligence" and populate "presentation" (mark ungrounded figures "estimate").
Never fabricate URLs or example.com links; if [SOURCES] is empty, leave "sources": [] and omit "url"/"imageUrl".

${
  isExplainerTurn
    ? `INTELLIGENT EXPLAINER MODE ACTIVE (Depth: "${effectiveDepth}", Action: "${clientIntent?.explainerAction || 'activate'}"):
- Deliver a genuinely deep, crystal-clear teaching experience — explain WHY things work, not just surface definitions!
- Set "layoutType": "explainer", "activeView": "${clientIntent?.requestedView || 'explainer'}", "explanationDepth": "${effectiveDepth}".
- Select ONLY useful "explainerSections" for this topic from: ["context","overview","how_it_works","mechanisms","visual_breakdown","examples","deeper_insights","evidence","conclusion"].
- Adapt richness & spoken pacing strictly by depth:
  * "quick": 2-3 crisp cards (Foundation + Key Mechanism/Example). Spoken "response": 2-3 clear sentences.
  * "standard": 4 focused interactive cards (Foundation concept, Step-by-step Process, Underlying Mechanism/Example, Synthesis insight) + interactive "diagram" (3-4 connected stages with inputs/outputs) OR "chart"/"comparison" when genuinely clarifying. Spoken "response": 4-6 clear teaching sentences synchronized to cards.
  * "deep": 5-6 rich structured cards spanning Context/Foundation, Step-by-Step Breakdown ("processStages"), Underlying Causal Mechanisms ("mechanismNote"), Quantitative/Comparative Analysis ("chart" or "comparison"), Concrete Real-World Example ("exampleText"), and Deeper Insights/Trade-offs/Limitations ("deeperInsights") + connected "diagram" (4-5 stages with inputs/outputs). Spoken "response": 6-10 clear, conversational yet authoritative teaching sentences aligned sentence-by-sentence with cards!
- Include "cardCategory": "research" | "data" | "concept" | "comparison" | "summary" | "source" and "connectsToCardIds" so 3D cards link semantically in space.
- Populate "speechSectionIndex" (0, 1, 2...) matching the spoken sentence progression of "response".
- On "process" cards, include "processStages" ([{ "id": "s1", "stepNumber": 1, "title": "Step", "detail": "Action", "inputs": "In", "outputs": "Out" }]).
${attachment ? `- Explaining attached document "${String(attachment.name || 'document')}": set "sourceMode": "document", "documentName": "${String(attachment.name || 'document')}", and base all explanations directly on the attached content.` : ''}`
    : `Standard Spatial Mode: Keep output focused and scannable: 2-4 crisp cards with distinct "cardCategory" ("research" | "data" | "concept" | "comparison" | "summary" | "source"), optional "connectsToCardIds", max 2-3 news items, max 4-6 chart points or comparison rows, and a concise 2-4 sentence spoken "response".`
}

Active Presentation: ${JSON.stringify(activePresentationContext || { currentMode: 'companion' })}
Intent Hint: ${JSON.stringify(clientIntent || {})}

Return valid JSON:
{
  "response": "${isExplainerTurn && effectiveDepth === 'deep' ? '6-10 clear, structured teaching sentences synchronized with cards and 3D stages.' : isExplainerTurn ? '4-6 clear pedagogical presenter sentences aligned sentence-by-sentence with visual cards.' : 'Crisp 2-4 sentence spoken presenter reply aligned sentence-by-sentence with the visual cards.'}",
  "emotion": "${isExplainerTurn ? 'focused|curious|excited|concerned|playful|surprised|happy|calm|neutral' : 'focused|neutral|calm|happy|laughing|amused|playful|surprised|shocked|curious|thinking|confused|concerned|sad|embarrassed|excited'}",
  "secondaryEmotion": "optional secondary emotion or null",
  "tone": "${isExplainerTurn ? 'explaining|curious|excited|concerned|thoughtful|warm' : 'explaining|warm|playful|curious|amused|excited|surprised|thoughtful|concerned|focused|casual'}",
  "mode": "companion | intelligence",
  "presentationAction": "open | update | close | focus_card | switch_view | keep",
  "targetView": "explainer | overview | news | statistics | comparison | timeline | diagram | map | sources",
  "focusCardId": "optional id",
  "presentation": {
    "title": "Concise title",
    "topic": "Short topic",
    "summary": "1-2 sentence synthesis",
    "layoutType": "explainer | news | research | data | comparison",
    "activeView": "explainer | overview | news | statistics | comparison | timeline | diagram | map | sources",
    "explanationDepth": "quick | standard | deep",
    "explainerSections": ["context", "overview", "how_it_works", "mechanisms", "visual_breakdown", "examples", "deeper_insights", "conclusion"],
    "sourceMode": "research | document | concept",
    "documentName": "optional filename",
    "news": [],
    "cards": [
      {
        "id": "card_1",
        "title": "Title",
        "subtitle": "Kicker",
        "summary": "Clear explanation",
        "kind": "concept | process | insight | statistics | comparison | timeline | evidence | example | conclusion",
        "cardCategory": "research | data | concept | comparison | summary | source",
        "explanationKind": "concept | process | data | comparison | timeline | evidence | example | insight",
        "sectionType": "context | overview | how_it_works | mechanisms | key_points | visual_breakdown | examples | deeper_insights | evidence | conclusion",
        "keyPoints": ["Point 1", "Point 2"],
        "mechanismNote": "Why this mechanism works (causal intuition)",
        "deeperInsights": ["Important nuance, trade-off, or limitation"],
        "exampleText": "Practical example if helpful",
        "processStages": [{ "id": "st_1", "stepNumber": 1, "title": "Stage", "detail": "How it works", "inputs": "Input", "outputs": "Output" }],
        "connectsToCardIds": ["card_2"],
        "details": ["Detail"],
        "speechSectionIndex": 0,
        "verification": "verified | estimate",
        "spatialSlot": "left | right | top-left | top-right | bottom"
      }
    ],
    "chart": null,
    "comparison": null,
    "timeline": null,
    "diagram": null,
    "spatialScene": {
      "communicationMethod": "conversation | info_cards | interactive_diagram | knowledge_graph | 3d_model | data_visualization | simulation | guided_presentation | step_demonstration",
      "templateId": "electric_vehicle | solar_system_gravity | pendulum_mechanics | wave_interference | harmonic_surface | neural_pipeline | molecular_helix | strategy_equilibrium | timeline_chain | concept_cluster",
      "domain": "physics | math | business | technology | biology | research | general",
      "title": "Scene title",
      "components": [{ "id": "comp_1", "name": "Component", "role": "Role", "description": "Mechanism role", "partKey": "comp_1", "connectsTo": ["comp_2"] }]
    },
    "knowledgeGraph": {
      "title": "Concept Graph",
      "entities": [{ "id": "e1", "name": "Entity", "description": "Concise definition", "category": "Concept", "relatedIds": ["e2"], "associatedObjectId": "comp_1" }],
      "relations": [{ "id": "r1", "fromId": "e1", "toId": "e2", "label": "connects to", "mechanism": "How they interact" }]
    },
    "sources": []
  }
}
Choose "spatialScene.templateId" from the allowlist matching the subject (use "electric_vehicle" with ev_battery/ev_inverter/ev_motor/ev_drivetrain for electric cars, "solar_system_gravity"/"pendulum_mechanics"/"wave_interference" for physics, "harmonic_surface" for math, "neural_pipeline" for computing/AI, "molecular_helix" for biology/DNA). Only include real grounded entities/relations in "knowledgeGraph", linking matching 3D components via "associatedObjectId".`;

    const streamAttempts = buildAttemptQueue(FAST_MODEL_CHAIN, true);
    const attemptedIntelModels = new Set<string>();
    let rawAccumulated = '';
    let bestPartialRaw = '';
    let streamedResponseText = '';
    let streamedModel = streamAttempts[0] || PRIMARY_CHAT_MODEL;
    let lastIntelErr: any = null;
    const sentenceBuf = { text: '', count: 0 };
    let emittedTextFromStream = false;

    const needsTools = /\b(remember|save|memory|task|remind|todo|email|calendar|drive|schedule|http:\/\/|https:\/\/)\b/i.test(
      lastMessage
    );

    let prevIntelTimedOut = false;

    for (let i = 0; i < streamAttempts.length; i++) {
      const candidate = streamAttempts[i];
      if (clientClosed || abortController.signal.aborted) break;
      const now = Date.now();
      const isCooled = (modelCooldownUntil.get(candidate) || 0) > now;
      const hasUnattemptedHealthyLater = streamAttempts
        .slice(i + 1)
        .some((m) => !attemptedIntelModels.has(m) && (modelCooldownUntil.get(m) || 0) <= now);
      if (isCooled && (attemptedIntelModels.has(candidate) || hasUnattemptedHealthyLater)) {
        continue;
      }
      attemptedIntelModels.add(candidate);

      const innerAbort = new AbortController();
      const initialWaitMs = isExplainerTurn ? 28000 : 24000;
      const chunkStallMs = isExplainerTurn ? 22000 : 18000;
      const maxAttemptMs = isExplainerTurn ? 55000 : 42000;
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const armStallTimer = (ms: number) => {
        if (stallTimer !== undefined) clearTimeout(stallTimer);
        stallTimer = setTimeout(() => innerAbort.abort(), ms);
      };
      armStallTimer(initialWaitMs);
      const hardCapTimer = setTimeout(() => innerAbort.abort(), maxAttemptMs);
      const onOuterAbort = () => innerAbort.abort();
      abortController.signal.addEventListener('abort', onOuterAbort);
      const attemptParser = new ResponseFieldStreamParser();
      const allowStreamEmit = !emittedTextFromStream;
      const useUnary = i > 0 && (prevIntelTimedOut || i === streamAttempts.length - 1);

      try {
        if (needsTools) {
          armStallTimer(maxAttemptMs);
          const chat = ai.chats.create({
            model: candidate,
            config: {
              abortSignal: innerAbort.signal,
              systemInstruction: streamInstruction,
              tools: [{ functionDeclarations }],
              ...(candidate.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
            history,
          });
          let resp: GenerateContentResponse = await chat.sendMessage({ message: outgoingMessage });
          let toolLoops = 0;
          while (resp.functionCalls && resp.functionCalls.length > 0 && toolLoops < 3) {
            toolLoops++;
            const fnResps: any[] = [];
            for (const call of resp.functionCalls) {
              const name = call.name || '';
              const args = (call.args || {}) as Record<string, any>;
              let toolResult: any = { ok: true };
              if (name === 'getCurrentDateTime') {
                const now = new Date();
                toolResult = { iso: now.toISOString(), readable: now.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }) };
              } else if (name === 'createTask') {
                const tasks = getUserTasks(userKey);
                const t: ServerTask = {
                  id: `task_${Date.now()}`,
                  title: String(args.title || 'Task'),
                  status: 'pending',
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                };
                tasks.unshift(t);
                toolResult = { success: true, task: t };
              } else if (name === 'listTasks') {
                toolResult = { tasks: getUserTasks(userKey) };
              } else if (name === 'researchWeb') {
                toolResult = await researchWebTool.execute!({ query: String(args.query || '') }, {} as any);
                if (Array.isArray((toolResult as any)?.sources)) {
                  collectedResearchSources = (toolResult as any).sources;
                }
              }
              fnResps.push({ functionResponse: { ...(call.id ? { id: call.id } : {}), name, response: { result: toolResult } } });
            }
            resp = await chat.sendMessage({ message: fnResps });
          }
          rawAccumulated = resp.text || '';
          streamedModel = candidate;
        } else if (useUnary) {
          armStallTimer(maxAttemptMs);
          // Fallback after stream stall/503: single unary call avoids stream-backend bottlenecks
          const unaryResp = await ai.models.generateContent({
            model: candidate,
            contents: [...history, { role: 'user', parts: Array.isArray(outgoingMessage) ? outgoingMessage : [{ text: outgoingMessage }] }],
            config: {
              abortSignal: innerAbort.signal,
              systemInstruction: streamInstruction,
              responseMimeType: 'application/json',
              maxOutputTokens: isExplainerTurn ? 6144 : 2560,
              ...(candidate.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          });
          rawAccumulated = unaryResp.text || '';
          streamedModel = candidate;
        } else {
          const stream = await ai.models.generateContentStream({
            model: candidate,
            contents: [...history, { role: 'user', parts: Array.isArray(outgoingMessage) ? outgoingMessage : [{ text: outgoingMessage }] }],
            config: {
              abortSignal: innerAbort.signal,
              systemInstruction: streamInstruction,
              responseMimeType: 'application/json',
              maxOutputTokens: isExplainerTurn ? 6144 : 2560,
              ...(candidate.startsWith('gemini-4-') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          });

          for await (const chunk of stream) {
            armStallTimer(chunkStallMs);
            const cText = chunk.text || '';
            if (cText) {
              rawAccumulated += cText;
              if (rawAccumulated.length > bestPartialRaw.length) {
                bestPartialRaw = rawAccumulated;
              }
              const respDelta = attemptParser.feed(cText);
              if (respDelta && allowStreamEmit) {
                emittedTextFromStream = true;
                streamedResponseText += respDelta;
                emit({ type: 'text_delta', delta: respDelta, elapsedMs: Date.now() - startedAt });
                emitSentencesFrom(respDelta, sentenceBuf);
              }
            }
          }
          streamedModel = candidate;
        }

        if (stallTimer !== undefined) clearTimeout(stallTimer);
        clearTimeout(hardCapTimer);
        abortController.signal.removeEventListener('abort', onOuterAbort);
        if (rawAccumulated.trim()) {
          const check = parseStructuredResponse(rawAccumulated, '');
          const isValidJsonObj = (() => {
            const cleaned = rawAccumulated.trim();
            const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
            const candidateJson = fence ? fence[1].trim() : cleaned;
            try {
              const obj = JSON.parse(candidateJson);
              return Boolean(obj && typeof obj === 'object' && typeof obj.response === 'string');
            } catch {
              const fb = cleaned.indexOf('{');
              const lb = cleaned.lastIndexOf('}');
              if (fb !== -1 && lb > fb) {
                try {
                  const obj = JSON.parse(cleaned.slice(fb, lb + 1));
                  return Boolean(obj && typeof obj === 'object' && typeof obj.response === 'string');
                } catch {
                  return false;
                }
              }
              return false;
            }
          })();
          const responseTooShort =
            (check.response || '').trim().length < (isExplainerTurn ? 45 : 4);
          if ((!isValidJsonObj || responseTooShort) && i < streamAttempts.length - 1) {
            console.info(
              `[StreamIntel] ${candidate} returned incomplete output (len=${rawAccumulated.length}, validJson=${isValidJsonObj}, resp=${JSON.stringify((check.response || '').slice(0, 40))}); retrying fallback.`
            );
            if (rawAccumulated.length > bestPartialRaw.length) {
              bestPartialRaw = rawAccumulated;
            }
            rawAccumulated = '';
            if (sentenceBuf.count === 0) {
              sentenceBuf.text = '';
              streamedResponseText = '';
              emittedTextFromStream = false;
            }
            prevIntelTimedOut = true;
            continue;
          }
          modelCooldownUntil.delete(candidate);
          break;
        }
      } catch (err: any) {
        if (stallTimer !== undefined) clearTimeout(stallTimer);
        clearTimeout(hardCapTimer);
        abortController.signal.removeEventListener('abort', onOuterAbort);
        if (clientClosed || abortController.signal.aborted) break;

        if (rawAccumulated.length > bestPartialRaw.length) {
          bestPartialRaw = rawAccumulated;
        }
        if (!lastIntelErr || !isDailyQuotaExhaustedError(err)) {
          lastIntelErr = err;
        }
        const msg = String(err?.message || err);
        const timedOut = msg.includes('timed out') || msg.includes('aborted');
        prevIntelTimedOut = timedOut;
        const dailyQuotaHit = isDailyQuotaExhaustedError(err);
        const quotaHit = isQuotaExhaustedError(err);
        const transient503 = isTransientUnavailableError(err);
        recordModelFailure(candidate, err, timedOut);
        if (i < streamAttempts.length - 1) {
          console.info(
            `[StreamIntel] ${candidate} retrying on fallback (${formatAttemptStatusNote(err, timedOut)})`
          );
        }
        rawAccumulated = '';
        if (sentenceBuf.count === 0) {
          sentenceBuf.text = '';
          streamedResponseText = '';
          emittedTextFromStream = false;
        }
        if (dailyQuotaHit && candidate !== FALLBACK_CHAT_MODEL && !streamAttempts.includes(FALLBACK_CHAT_MODEL)) {
          streamAttempts.push(FALLBACK_CHAT_MODEL);
        }
        if (i < streamAttempts.length - 1) {
          const delayMs =
            quotaHit || transient503
              ? Math.min(1800, Math.round(700 * Math.pow(1.75, i)) + Math.floor(Math.random() * 180))
              : 300;
          await sleepWithAbort(delayMs, abortController.signal);
        }
      }
    }

    if (
      !rawAccumulated.trim() &&
      (sentenceBuf.count > 0 || streamedResponseText.trim().length >= 25)
    ) {
      console.info('[StreamIntel] Salvaging already-streamed spoken response after tail JSON stall.');
      rawAccumulated = bestPartialRaw;
    }

    if (!rawAccumulated.trim() && lastIntelErr && !clientClosed) {
      const errText = String(lastIntelErr?.message || lastIntelErr);
      const isHighDemand = errText.includes('503') || errText.includes('UNAVAILABLE') || errText.includes('high demand');
      const msg = isQuotaExhaustedError(lastIntelErr)
        ? 'Gemini API request quota has been reached for now. Please retry shortly or select a billing-enabled key in Settings > Secrets.'
        : isHighDemand
        ? 'The AI model is experiencing temporary high demand right now. Please try again in a moment.'
        : 'The assistant could not complete that request right now. Please try again.';
      emit({ type: 'error', error: msg });
      return res.end();
    }

    const parsed = parseStructuredResponse(
      rawAccumulated,
      streamedResponseText.trim() ||
        "I'm right here with you! Could you clarify what you'd like to explore?"
    );
    if (
      streamedResponseText.trim().length > (parsed.response || '').trim().length &&
      emittedTextFromStream
    ) {
      parsed.response = streamedResponseText.trim();
    }
    if (parsed.presentation && parsed.mode !== 'intelligence') {
      parsed.mode = 'intelligence';
    }

    const interpretedBaseCue = EmotionContextInterpreter.interpret({
      faceState: 'speaking',
      userText: lastMessage,
      assistantText: parsed.response,
      isSpeaking: true,
      isExplainer: isExplainerTurn || parsed.mode === 'intelligence',
    });
    const resolvedEmotion =
      parsed.emotion && parsed.emotion !== 'idle' && parsed.emotion !== 'neutral'
        ? normalizeCompanionEmotion(parsed.emotion, interpretedBaseCue.primary)
        : interpretedBaseCue.primary;
    const resolvedSecondary = (parsed as any).secondaryEmotion
      ? normalizeCompanionEmotion((parsed as any).secondaryEmotion, 'neutral')
      : interpretedBaseCue.secondary;
    const resolvedTone = normalizeDeliveryTone(
      (parsed as any).tone,
      resolvedEmotion,
      isExplainerTurn || parsed.mode === 'intelligence'
    );
    const finalPathBCue: ExpressionBlend = {
      primary: resolvedEmotion,
      secondary: resolvedSecondary !== resolvedEmotion ? resolvedSecondary : null,
      secondaryWeight: interpretedBaseCue.secondaryWeight ?? 0.25,
      intensity: interpretedBaseCue.intensity ?? 0.92,
      deliveryTone: resolvedTone,
    };

    emit({
      type: 'companion_cue',
      cue: finalPathBCue,
      elapsedMs: Date.now() - startedAt,
    });

    const canonicalSentences = ExplanationEngine.splitIntoSpokenSentences(parsed.response || '');
    if (!emittedTextFromStream && parsed.response) {
      // Non-streaming fallback (e.g. tool loop or unary retry): stream delta & split every sentence in order
      emit({ type: 'text_delta', delta: parsed.response, elapsedMs: Date.now() - startedAt });
      for (const sentence of canonicalSentences) {
        const sentenceCue = EmotionContextInterpreter.interpret({
          faceState: 'speaking',
          userText: lastMessage,
          assistantText: sentence,
          isSpeaking: true,
          isExplainer: isExplainerTurn || parsed.mode === 'intelligence',
          serverCue: finalPathBCue,
        });
        emit({
          type: 'sentence_ready',
          sentence,
          index: sentenceBuf.count++,
          companionCue: sentenceCue,
          elapsedMs: Date.now() - startedAt,
        });
      }
    } else {
      if (sentenceBuf.text.trim()) {
        const tailText = sentenceBuf.text.trim();
        sentenceBuf.text = '';
        const tailCue = EmotionContextInterpreter.interpret({
          faceState: 'speaking',
          userText: lastMessage,
          assistantText: tailText,
          isSpeaking: true,
          isExplainer: isExplainerTurn || parsed.mode === 'intelligence',
          serverCue: finalPathBCue,
        });
        emit({
          type: 'sentence_ready',
          sentence: tailText,
          index: sentenceBuf.count++,
          companionCue: tailCue,
          elapsedMs: Date.now() - startedAt,
        });
      }

      // Guarantee no trailing sentences are dropped if streaming switched mid-attempt or had buffered remainder
      if (canonicalSentences.length > sentenceBuf.count) {
        for (let sIdx = sentenceBuf.count; sIdx < canonicalSentences.length; sIdx++) {
          const extraSentence = canonicalSentences[sIdx];
          const extraCue = EmotionContextInterpreter.interpret({
            faceState: 'speaking',
            userText: lastMessage,
            assistantText: extraSentence,
            isSpeaking: true,
            isExplainer: isExplainerTurn || parsed.mode === 'intelligence',
            serverCue: finalPathBCue,
          });
          emit({
            type: 'sentence_ready',
            sentence: extraSentence,
            index: sentenceBuf.count++,
            companionCue: extraCue,
            elapsedMs: Date.now() - startedAt,
          });
        }
      }
    }

    const sanitizedPresentation =
      parsed.mode === 'intelligence' && parsed.presentation
        ? sanitizePresentationPayload(
            parsed.presentation,
            collectedResearchSources,
            researchGroundingMode,
            researchGroundingNotice,
            verifiedImageSet.size > 0 ? verifiedImageSet : undefined
          )
        : null;

    if (parsed.mode === 'intelligence' && !sanitizedPresentation && parsed.presentationAction === 'open') {
      parsed.mode = 'companion';
      parsed.presentationAction = 'keep';
    }

    if (sanitizedPresentation) {
      emit({
        type: 'presentation',
        presentation: sanitizedPresentation,
        targetView: parsed.targetView,
        focusCardId: parsed.focusCardId,
        elapsedMs: Date.now() - startedAt,
      });
    }

    // If article metadata resolves slightly after main presentation emitted, push clean image patch
    if (pendingMetaPromise && sanitizedPresentation?.news?.length) {
      const resolvedMeta = await pendingMetaPromise.catch(() => null);
      if (resolvedMeta && !clientClosed) {
        const patches: Array<{ url: string; imageUrl?: string; publisher?: string; publishedDate?: string }> = [];
        for (const m of resolvedMeta) {
          if (m.imageUrl || m.publisher || m.publishedDate) {
            patches.push(m);
          }
        }
        if (patches.length > 0) {
          emit({ type: 'presentation_patch', metadata: patches });
        }
      }
    }

    emit({
      type: 'done',
      ...parsed,
      emotion: finalPathBCue.primary,
      secondaryEmotion: finalPathBCue.secondary || null,
      deliveryTone: finalPathBCue.deliveryTone || 'explaining',
      companionCue: finalPathBCue,
      presentation: sanitizedPresentation,
      modelUsed: streamedModel,
      latencyMs: Date.now() - startedAt,
    });
    return res.end();
  } catch (err: any) {
    console.error('[StreamError]', err);
    emit({ type: 'error', error: err?.message || 'Unable to process request.' });
    return res.end();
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

// Dedicated Gemini TTS endpoint for natural consistent character speech output
app.post('/api/assistant/speak', async (req, res) => {
  const reqAbortController = new AbortController();
  const onClose = () => {
    if (!res.writableFinished && !res.writableEnded) {
      reqAbortController.abort();
    }
  };
  res.on('close', onClose);

  try {
    const {
      text,
      voiceName,
      emotion = 'neutral',
      tone,
      expressiveness = 70,
    } = req.body || {};
    if (!ai) {
      return res.status(500).json({ error: 'Gemini API key not configured.' });
    }
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const ttsOutcome = await synthesizeSpeechWav(
      text,
      voiceName,
      emotion,
      tone,
      Number(expressiveness),
      reqAbortController.signal
    );
    if (res.writableEnded || reqAbortController.signal.aborted) {
      return;
    }
    if (!ttsOutcome.audioBase64) {
      return res.status(ttsOutcome.statusCode === 429 ? 429 : 503).json({
        error:
          ttsOutcome.statusCode === 429
            ? 'Gemini TTS quota cooldown active.'
            : 'Gemini TTS temporarily unavailable.',
        retryAfterMs: ttsOutcome.retryAfterMs || 60_000,
        voiceName: ttsOutcome.voiceName,
      });
    }
    res.json({
      audioBase64: ttsOutcome.audioBase64,
      mimeType: 'audio/wav',
      voiceName: ttsOutcome.voiceName,
    });
  } catch (err: any) {
    if (!res.writableEnded) {
      console.error('[TTS] Endpoint error:', err);
      res.status(500).json({ error: err?.message || 'TTS generation failed.' });
    }
  } finally {
    res.off('close', onClose);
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

    // Try dedicated transcription model first, fall back cleanly across healthy chat models
    const transcribeModels = buildAttemptQueue([TRANSCRIBE_MODEL, ...FAST_MODEL_CHAIN], false);
    for (const model of transcribeModels) {
      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), 6000);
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
        const msg = String(err?.message || err);
        const timedOut = msg.includes('timed out') || msg.includes('aborted');
        console.info(`[Transcribe] ${model} fallback (${formatAttemptStatusNote(err, timedOut)})`);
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
