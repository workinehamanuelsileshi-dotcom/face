import * as THREE from 'three';
import {
  CharacterProfileId,
  CommunicationState,
  ExpressionBlend,
  ExpressionAnimationPreferences,
  InteractionPreferences,
  PresentationFocusTarget,
  PresentationMode,
  ResearchPhase,
  Theme,
} from '../types';
import { GestureEnvelope } from '../controllers/SpeechGestureSynchronizer';

export interface CharacterUpdateContext {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  isSpeaking: boolean;
  speechAmplitude: number;
  acknowledgmentNonce: number;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  focus: PresentationFocusTarget;
  envelope: GestureEnvelope;
  targetWorldPos: THREE.Vector3;
  secondaryTargetWorldPos: THREE.Vector3 | null;
  hasActive3DSelection: boolean;
  isComparingObjects: boolean;
  pointerNorm: { x: number; y: number };
  pointerActive: boolean;
  lastPointerMoveAt: number;
  contentGlanceSide: 'left' | 'right' | 'center';
  contentGlanceNonce: number;
  selectionGlanceNonce: number;
  selectionGlanceSide: 'left' | 'right' | 'center';
  cameraPosition: THREE.Vector3;
  reducedMotion: boolean;
  expressionAnimation: ExpressionAnimationPreferences;
  interaction: InteractionPreferences;
}

export interface CharacterAnimationOutput {
  handWorldPos: THREE.Vector3;
  handTetherActive: boolean;
  researchGlanceSide: 'left' | 'right' | 'center';
}

export interface CharacterAdapter {
  id: CharacterProfileId;
  root: THREE.Group;
  setTheme: (theme: Theme) => void;
  update: (ctx: CharacterUpdateContext) => CharacterAnimationOutput;
  dispose: () => void;
}

/**
 * Lazy-loads ONLY the requested 3D character rig & its animation controller so inactive
 * character meshes, procedural textures, and geometries stay unallocated until chosen.
 */
export async function loadCharacterAdapter(
  _id: CharacterProfileId,
  initialTheme: Theme
): Promise<CharacterAdapter> {
  // Original sculpted ceramic Face AI robot orchestrated through UnifiedPresenceController
  const [{ buildRobot3DModel }, { UnifiedPresenceController }] = await Promise.all([
    import('./Robot3DModel'),
    import('../controllers/UnifiedPresenceController'),
  ]);

  const rig = buildRobot3DModel();
  const presenceCtrl = new UnifiedPresenceController();
  rig.setTheme(initialTheme);

  return {
    id: 'face-ai-default',
    root: rig.root,
    setTheme: (theme) => rig.setTheme(theme),
    update: (ctx) => presenceCtrl.update(rig, ctx),
    dispose: () => rig.dispose(),
  };
}
