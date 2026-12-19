import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  loginWithGoogle,
  logoutUser,
  OperationType,
} from '../firebase';
import {
  Message,
  PresentationPayload,
  PresentationViewType,
  SavedSpatialSceneState,
  SavedSpatialSpace,
  Settings,
} from '../types';
import { normalizeSettings } from '../utils/storage';

const LOCAL_STORAGE_KEY = 'face_ai_saved_spaces_v1';
const MAX_SAVED_SPACES = 20;

const ALLOWED_VIEWS: ReadonlySet<PresentationViewType> = new Set([
  'explainer',
  'overview',
  'knowledge_graph',
  'news',
  'statistics',
  'comparison',
  'timeline',
  'diagram',
  'map',
  'sources',
]);

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeId(raw?: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 4) return cleaned;
  return `space_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizePresentation(raw: PresentationPayload): PresentationPayload {
  const safeView: PresentationViewType = ALLOWED_VIEWS.has(raw.activeView)
    ? raw.activeView
    : 'overview';

  const compact: PresentationPayload = {
    id: String(raw.id || `pres_${Date.now()}`).slice(0, 120),
    title: String(raw.title || 'Spatial Brief').slice(0, 200),
    topic: String(raw.topic || raw.title || 'General').slice(0, 160),
    summary: String(raw.summary || '').slice(0, 800),
    layoutType: raw.layoutType,
    communicationMethod: raw.communicationMethod,
    activeView: safeView,
    availableViews: (raw.availableViews || [safeView]).filter((v) =>
      ALLOWED_VIEWS.has(v)
    ),
    explanationDepth: raw.explanationDepth,
    explainerSections: raw.explainerSections?.slice(0, 8),
    sourceMode: raw.sourceMode,
    documentName: raw.documentName ? raw.documentName.slice(0, 140) : undefined,
    news: raw.news?.slice(0, 6),
    cards: (raw.cards || []).slice(0, 6),
    chart: raw.chart || null,
    comparison: raw.comparison || null,
    timeline: raw.timeline?.slice(0, 10),
    diagram: raw.diagram?.slice(0, 10),
    mapPoints: raw.mapPoints?.slice(0, 12),
    spatialScene: raw.spatialScene || null,
    knowledgeGraph: raw.knowledgeGraph
      ? {
          ...raw.knowledgeGraph,
          entities: raw.knowledgeGraph.entities.slice(0, 14),
          relations: raw.knowledgeGraph.relations.slice(0, 20),
        }
      : null,
    sources: (raw.sources || []).slice(0, 10),
    dataStatus: raw.dataStatus || {
      mode: 'model-knowledge',
      verifiedCount: 0,
    },
    focusCardId: raw.focusCardId,
  };

  return stripUndefined(compact);
}

function sanitizeSimulationValues(
  values?: Record<string, number>
): Record<string, number> | undefined {
  if (!values) return undefined;
  const entries = Object.entries(values)
    .filter(([k, v]) => k.length > 0 && typeof v === 'number' && Number.isFinite(v))
    .slice(0, 16);
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries);
}

function sanitizeConversationExcerpt(
  messages?: Message[]
): Array<{ role: 'user' | 'assistant'; content: string }> | undefined {
  if (!messages || messages.length === 0) return undefined;
  return messages.slice(-8).map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: String(m.content || '').slice(0, 400),
  }));
}

function sanitizeSceneState(
  raw?: SavedSpatialSceneState
): SavedSpatialSceneState | undefined {
  if (!raw) return undefined;
  const hidden = Array.isArray(raw.hiddenObjectIds)
    ? raw.hiddenObjectIds
        .map((id) => String(id || '').slice(0, 120))
        .filter(Boolean)
        .slice(0, 16)
    : [];

  const clean = stripUndefined<SavedSpatialSceneState>({
    ...(raw.selectedCardId
      ? { selectedCardId: String(raw.selectedCardId).slice(0, 120) }
      : {}),
    ...(raw.selected3DObjectId
      ? { selected3DObjectId: String(raw.selected3DObjectId).slice(0, 120) }
      : {}),
    ...(raw.selected3DObjectKind ? { selected3DObjectKind: raw.selected3DObjectKind } : {}),
    ...(raw.selected3DObjectLabel
      ? { selected3DObjectLabel: String(raw.selected3DObjectLabel).slice(0, 140) }
      : {}),
    ...(raw.selectedGraphEntityId
      ? { selectedGraphEntityId: String(raw.selectedGraphEntityId).slice(0, 120) }
      : {}),
    ...(typeof raw.exploded === 'boolean' ? { exploded: raw.exploded } : {}),
    ...(raw.isolatedObjectId
      ? { isolatedObjectId: String(raw.isolatedObjectId).slice(0, 120) }
      : {}),
    ...(hidden.length > 0 ? { hiddenObjectIds: hidden } : {}),
    ...(raw.explanationDepth ? { explanationDepth: raw.explanationDepth } : {}),
    ...(typeof raw.explainerModeEnabled === 'boolean'
      ? { explainerModeEnabled: raw.explainerModeEnabled }
      : {}),
    ...(raw.cameraPreset ? { cameraPreset: raw.cameraPreset } : {}),
  });

  return Object.keys(clean).length > 0 ? clean : undefined;
}

function readLocalSpaces(): SavedSpatialSpace[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && s.presentation)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, MAX_SAVED_SPACES);
  } catch {
    return [];
  }
}

function writeLocalSpaces(spaces: SavedSpatialSpace[]): void {
  try {
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify(spaces.slice(0, MAX_SAVED_SPACES))
    );
  } catch {
    // Ignore localStorage quota overflow
  }
}

export class SpatialPersistenceManager {
  static subscribeAuth(
    callback: (user: User | null, authReady: boolean) => void
  ): () => void {
    return onAuthStateChanged(auth, (user) => {
      callback(user, true);
    });
  }

  static async signIn(): Promise<User | null> {
    return loginWithGoogle();
  }

  static async signOut(): Promise<void> {
    return logoutUser();
  }

  static async listSpaces(user: User | null): Promise<SavedSpatialSpace[]> {
    const uid = user?.uid;
    if (!uid) {
      return readLocalSpaces();
    }

    const colPath = `users/${uid}/spatialSpaces`;
    try {
      const q = query(
        collection(db, 'users', uid, 'spatialSpaces'),
        where('userId', '==', uid),
        limit(MAX_SAVED_SPACES)
      );
      const snap = await getDocs(q);
      const items: SavedSpatialSpace[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Omit<SavedSpatialSpace, 'id'>;
        if (data && data.presentation) {
          items.push({
            id: docSnap.id,
            ...data,
          });
        }
      });
      items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return items;
    } catch (error) {
      throw handleFirestoreError(error, OperationType.LIST, colPath);
    }
  }

  static async saveSpace(params: {
    user: User | null;
    presentation: PresentationPayload;
    activeView: PresentationViewType;
    simulationValues?: Record<string, number>;
    messages?: Message[];
    sceneState?: SavedSpatialSceneState;
    existingSpaces?: SavedSpatialSpace[];
  }): Promise<SavedSpatialSpace> {
    const {
      user,
      presentation,
      activeView,
      simulationValues,
      messages,
      sceneState,
      existingSpaces = [],
    } = params;

    const now = Date.now();
    const existingId = presentation.savedSpaceId;
    const existingRecord = existingId
      ? existingSpaces.find((s) => s.id === existingId)
      : undefined;

    const spaceId = sanitizeId(existingId);
    const createdAt = existingRecord?.createdAt || now;
    const updatedAt = Math.max(now, createdAt);
    const safeView: PresentationViewType = ALLOWED_VIEWS.has(activeView)
      ? activeView
      : 'overview';

    const compactPresentation = sanitizePresentation(presentation);
    const safeSim = sanitizeSimulationValues(simulationValues);
    const safeExcerpt = sanitizeConversationExcerpt(messages);
    const safeSceneState = sanitizeSceneState(sceneState);

    const recordWithoutId = stripUndefined({
      userId: user?.uid || 'local',
      title: String(presentation.title || 'Spatial Space').slice(0, 140),
      topic: String(presentation.topic || presentation.title || 'General').slice(0, 160),
      summary: String(presentation.summary || '').slice(0, 800),
      activeView: safeView,
      presentation: compactPresentation,
      ...(safeSim ? { simulationValues: safeSim } : {}),
      ...(safeExcerpt && safeExcerpt.length > 0
        ? { conversationExcerpt: safeExcerpt }
        : {}),
      ...(safeSceneState ? { sceneState: safeSceneState } : {}),
      createdAt,
      updatedAt,
    });

    const serializedSize = JSON.stringify(recordWithoutId).length;
    if (serializedSize > 850_000) {
      throw new Error('Saved spatial workspace exceeds storage size limit.');
    }

    const fullRecord: SavedSpatialSpace = {
      id: spaceId,
      ...recordWithoutId,
    };

    const uid = user?.uid;
    if (!uid) {
      const current = readLocalSpaces().filter((s) => s.id !== spaceId);
      writeLocalSpaces([fullRecord, ...current]);
      return fullRecord;
    }

    const docPath = `users/${uid}/spatialSpaces/${spaceId}`;
    const docRef = doc(db, 'users', uid, 'spatialSpaces', spaceId);

    if (existingRecord) {
      try {
        await updateDoc(
          docRef,
          stripUndefined({
            title: recordWithoutId.title,
            topic: recordWithoutId.topic,
            summary: recordWithoutId.summary,
            activeView: recordWithoutId.activeView,
            presentation: recordWithoutId.presentation,
            ...(safeSim ? { simulationValues: safeSim } : {}),
            ...(safeExcerpt && safeExcerpt.length > 0
              ? { conversationExcerpt: safeExcerpt }
              : {}),
            ...(safeSceneState ? { sceneState: safeSceneState } : {}),
            updatedAt,
          })
        );
        return fullRecord;
      } catch (error) {
        throw handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    }

    try {
      await setDoc(docRef, recordWithoutId);
      return fullRecord;
    } catch (error) {
      throw handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  static async deleteSpace(user: User | null, spaceId: string): Promise<void> {
    const safeId = sanitizeId(spaceId);
    const uid = user?.uid;
    if (!uid) {
      const current = readLocalSpaces().filter((s) => s.id !== safeId);
      writeLocalSpaces(current);
      return;
    }

    const docPath = `users/${uid}/spatialSpaces/${safeId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'spatialSpaces', safeId));
    } catch (error) {
      throw handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  }

  static async loadUserPreferences(user: User | null): Promise<Settings | null> {
    if (!user?.uid) return null;
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (!snap.exists()) return null;
      const data = snap.data() as { customization?: Partial<Settings> } | undefined;
      if (!data?.customization || typeof data.customization !== 'object') {
        return null;
      }
      return normalizeSettings(data.customization);
    } catch (error) {
      console.warn('[PreferencesSync] Skipping cloud preference load:', error);
      return null;
    }
  }

  static async saveUserPreferences(
    user: User | null,
    settings: Settings
  ): Promise<void> {
    if (!user?.uid || !user.emailVerified) return;
    try {
      const clean = stripUndefined(normalizeSettings(settings));
      await setDoc(
        doc(db, 'users', user.uid),
        { customization: clean },
        { merge: true }
      );
    } catch (error) {
      console.warn('[PreferencesSync] Skipping cloud preference save:', error);
    }
  }
}
