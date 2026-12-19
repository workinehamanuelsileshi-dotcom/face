import * as THREE from 'three';
import {
  CommunicationState,
  CompanionEmotion,
  ExpressionBlend,
} from '../types';

export interface SpeechMouthShape {
  isActivelySpeaking: boolean;
  openY: number;       // 0..1 vertical aperture
  widthX: number;      // 0.55..1.35 horizontal spread
  roundness: number;   // 0..1 ("O"/"U" rounding)
  jawDrop: number;     // 0..1 lower lip/jaw descent
  cornerLift: number;  // -1..+1 emotional smile/frown bias carried during speech
}

export interface ExpressionTransitionSnapshot {
  blend: ExpressionBlend;
  anticipation: number; // -1 (brief dip/inhale) -> +1 (rebound pop) -> 0
  transitionProgress: number; // 0..1
  energyPulse: number;
}

const HIGH_ENERGY_EMOTIONS = new Set<CompanionEmotion>([
  'surprised',
  'shocked',
  'excited',
  'laughing',
  'playful',
]);

const GENTLE_TRANSITION_EMOTIONS = new Set<CompanionEmotion>([
  'sad',
  'crying',
  'sleepy',
  'calm',
  'concerned',
  'neutral',
]);

/**
 * Tracks continuous transitions between emotional states (with interruption safety,
 * calibrated transition durations, compatible blending, and brief anticipation micro-phases
 * on sudden high-energy expressions).
 */
export class ExpressionTransitionTracker {
  private currentPrimary: CompanionEmotion = 'neutral';
  private fromPrimary: CompanionEmotion = 'neutral';
  private targetPrimary: CompanionEmotion = 'neutral';

  private fromSecondary: CompanionEmotion | null = null;
  private targetSecondary: CompanionEmotion | null = null;
  private currentSecondaryWeight = 0;
  private targetSecondaryWeight = 0;

  private currentIntensity = 0.9;
  private targetIntensity = 0.9;

  private transitionElapsed = 1;
  private transitionDuration = 0.24;

  private anticipationTimer = 0;
  private anticipationDuration = 0.19;
  private anticipationSign = 0;

  private lastResolvedTime = 0;

  update(
    requested: ExpressionBlend | undefined | null,
    faceState: CommunicationState,
    dt: number,
    elapsed: number,
    reducedMotion: boolean
  ): ExpressionTransitionSnapshot {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const fallbackEmotion: CompanionEmotion =
      faceState === 'listening'
        ? 'listening'
        : faceState === 'thinking'
        ? 'thinking'
        : faceState === 'understanding'
        ? 'curious'
        : faceState === 'speaking'
        ? 'speaking'
        : 'neutral';

    const nextPrimary: CompanionEmotion = requested?.primary || fallbackEmotion;
    const nextSecondary: CompanionEmotion | null = requested?.secondary || null;
    const nextSecWeight =
      nextSecondary && nextSecondary !== nextPrimary
        ? THREE.MathUtils.clamp(requested?.secondaryWeight ?? 0.24, 0, 0.5)
        : 0;
    const nextIntensity = THREE.MathUtils.clamp(requested?.intensity ?? 0.94, 0.35, 1.15);

    if (nextPrimary !== this.targetPrimary) {
      this.fromPrimary = this.currentPrimary;
      this.targetPrimary = nextPrimary;
      this.fromSecondary = this.targetSecondary;
      this.transitionElapsed = 0;

      if (reducedMotion) {
        this.transitionDuration = 0.08;
        this.anticipationTimer = 0;
      } else if (HIGH_ENERGY_EMOTIONS.has(nextPrimary)) {
        this.transitionDuration = nextPrimary === 'shocked' || nextPrimary === 'surprised' ? 0.17 : 0.22;
        this.anticipationTimer = this.anticipationDuration;
        this.anticipationSign = 1;
      } else if (GENTLE_TRANSITION_EMOTIONS.has(nextPrimary)) {
        this.transitionDuration = 0.34;
        this.anticipationTimer = 0;
      } else {
        this.transitionDuration = 0.24;
        this.anticipationTimer = 0;
      }
      this.lastResolvedTime = elapsed;
    }

    if (nextSecondary !== this.targetSecondary) {
      this.fromSecondary = this.targetSecondary;
      this.targetSecondary = nextSecondary;
    }
    this.targetSecondaryWeight = nextSecWeight;
    this.targetIntensity = nextIntensity;

    // Advance transition progress smoothly
    if (this.transitionElapsed < this.transitionDuration) {
      this.transitionElapsed = Math.min(
        this.transitionDuration,
        this.transitionElapsed + safeDt
      );
    }
    const rawT =
      this.transitionDuration > 0
        ? this.transitionElapsed / this.transitionDuration
        : 1;
    // Smooth cubic ease-out
    const easedT = 1 - Math.pow(1 - rawT, 3);

    if (easedT >= 0.85) {
      this.currentPrimary = this.targetPrimary;
    }

    this.currentSecondaryWeight = THREE.MathUtils.damp(
      this.currentSecondaryWeight,
      this.targetSecondaryWeight,
      10,
      safeDt
    );
    this.currentIntensity = THREE.MathUtils.damp(
      this.currentIntensity,
      this.targetIntensity,
      10,
      safeDt
    );

    // Subtle settle decay when idling quietly on an intense spike for > 5s
    const age = elapsed - this.lastResolvedTime;
    const settleFactor =
      faceState === 'idle' &&
      this.targetPrimary !== 'neutral' &&
      this.targetPrimary !== 'calm' &&
      this.targetPrimary !== 'sleepy' &&
      age > 6.5
        ? Math.max(0.74, 1 - (age - 6.5) * 0.025)
        : 1;

    // Anticipation curve: brief dip (-0.55) for first 35%, then crisp spring overshoot (+0.45)
    let anticipation = 0;
    if (this.anticipationTimer > 0 && !reducedMotion) {
      this.anticipationTimer = Math.max(0, this.anticipationTimer - safeDt);
      const p = 1 - this.anticipationTimer / this.anticipationDuration;
      if (p < 0.35) {
        const dip = Math.sin((p / 0.35) * Math.PI);
        anticipation = -0.58 * dip * this.anticipationSign;
      } else {
        const pop = Math.sin(((p - 0.35) / 0.65) * Math.PI);
        anticipation = 0.42 * pop * this.anticipationSign;
      }
    }

    // Build smoothly cross-faded ExpressionBlend when mid-transition between two distinct primary emotions
    const blendedSecondary: CompanionEmotion | null =
      easedT < 0.92 && this.fromPrimary !== this.targetPrimary
        ? this.fromPrimary
        : this.targetSecondary;
    const blendedSecWeight =
      easedT < 0.92 && this.fromPrimary !== this.targetPrimary
        ? THREE.MathUtils.clamp((1 - easedT) * 0.5, 0, 0.5)
        : this.currentSecondaryWeight;

    const energyPulse =
      HIGH_ENERGY_EMOTIONS.has(this.targetPrimary) && !reducedMotion
        ? 0.5 + 0.5 * Math.sin(elapsed * 5.2)
        : 0;

    return {
      blend: {
        primary: this.targetPrimary,
        secondary: blendedSecondary,
        secondaryWeight: blendedSecWeight,
        intensity: THREE.MathUtils.clamp(this.currentIntensity * settleFactor, 0.35, 1.15),
        deliveryTone: requested?.deliveryTone,
      },
      anticipation,
      transitionProgress: easedT,
      energyPulse,
    };
  }
}

/**
 * Generates varied, non-repetitive speech mouth articulation from live voice amplitude,
 * syllable cadence, and current emotional tone, while guaranteeing strictly closed rest on listening.
 */
export class SpeechVisemeSynthesizer {
  private lastOpenAt = -1;
  private smoothOpen = 0;
  private smoothWidth = 1;
  private smoothRound = 0;

  update(
    params: {
      isSpeaking: boolean;
      faceState: CommunicationState;
      speechAmplitude: number;
      emotion: CompanionEmotion;
      smileBias: number;
      widthBias: number;
      dt: number;
      elapsed: number;
      reducedMotion: boolean;
    },
    out: SpeechMouthShape
  ): SpeechMouthShape {
    const {
      isSpeaking,
      faceState,
      speechAmplitude,
      emotion,
      smileBias,
      widthBias,
      dt,
      elapsed,
      reducedMotion,
    } = params;

    const canSpeak = isSpeaking && faceState !== 'listening';
    const rawAmp = canSpeak ? THREE.MathUtils.clamp(speechAmplitude, 0, 1) : 0;

    if (canSpeak && rawAmp > 0.065) {
      this.lastOpenAt = elapsed;
    }
    const withinSyllableHold =
      canSpeak && this.lastOpenAt >= 0 && elapsed - this.lastOpenAt < 0.135;
    const active = canSpeak && (rawAmp > 0.065 || withinSyllableHold);

    if (active) {
      const effectiveAmp = rawAmp > 0.065 ? rawAmp : 0.12;
      // Pseudo-syllabic dual-harmonic phoneme cadence (prevents flat robotic pulsing)
      const cadA = reducedMotion ? 0 : Math.sin(elapsed * 13.4);
      const cadB = reducedMotion ? 0 : Math.cos(elapsed * 8.1 + 0.7);
      const cadC = reducedMotion ? 0 : Math.sin(elapsed * 5.3 + 1.9);

      const vowelPulse = THREE.MathUtils.clamp(0.84 + cadA * 0.18 + cadB * 0.09, 0.48, 1.24);
      const roundWave = THREE.MathUtils.clamp(
        0.24 + (cadB * 0.5 + 0.5) * 0.42 - Math.max(0, smileBias) * 0.18,
        0.04,
        0.82
      );
      const spreadWave = THREE.MathUtils.clamp(
        (0.92 + cadC * 0.1 - roundWave * 0.24) * widthBias,
        0.74,
        1.14
      );

      const emotionOpenBoost =
        emotion === 'excited' || emotion === 'laughing' || emotion === 'surprised' || emotion === 'shocked'
          ? 1.08
          : emotion === 'concerned' || emotion === 'sad' || emotion === 'sleepy'
          ? 0.84
          : 1.0;

      const targetOpen = THREE.MathUtils.clamp(
        (0.1 + effectiveAmp * 0.42 * vowelPulse) * emotionOpenBoost,
        0.06,
        0.48
      );

      this.smoothOpen = THREE.MathUtils.damp(this.smoothOpen, targetOpen, 26, dt);
      this.smoothWidth = THREE.MathUtils.damp(this.smoothWidth, spreadWave, 20, dt);
      this.smoothRound = THREE.MathUtils.damp(
        this.smoothRound,
        emotion === 'surprised' || emotion === 'shocked'
          ? Math.max(0.5, roundWave)
          : roundWave,
        18,
        dt
      );
    } else {
      this.smoothOpen = THREE.MathUtils.damp(this.smoothOpen, 0, 22, dt);
      this.smoothWidth = THREE.MathUtils.damp(this.smoothWidth, widthBias, 14, dt);
      this.smoothRound = THREE.MathUtils.damp(this.smoothRound, 0, 16, dt);
    }

    out.isActivelySpeaking = active || this.smoothOpen > 0.045;
    out.openY = this.smoothOpen;
    out.widthX = this.smoothWidth;
    out.roundness = this.smoothRound;
    out.jawDrop = THREE.MathUtils.clamp(this.smoothOpen * 0.85, 0, 1);
    out.cornerLift = smileBias;
    return out;
  }
}

/**
 * Shared dynamic 3D mouth lip-loop geometry builder & zero-allocation vertex updater.
 * Draws a continuous smooth upper/lower sculpted lip loop + inner recessed cavity curve
 * so characters transition seamlessly across resting smile, downturn, D-grin, rounded 'O',
 * wavy/asymmetric smirks, and multi-shape speech without jarring `.visible` popping.
 */
export interface DynamicMouthGeometryBundle {
  lipGeometry: THREE.BufferGeometry;
  cavityGeometry: THREE.BufferGeometry;
  update: (params: {
    width: number;
    smile: number;
    openAmount: number;
    roundness: number;
    skewZ: number;
    thickness: number;
    curveDepth: number;
  }) => void;
}

export function createDynamicMouthGeometry(
  radialSegments = 28,
  tubeSegments = 10
): DynamicMouthGeometryBundle {
  // Build a closed tubular loop of (radialSegments) rings x (tubeSegments) circle cross-section
  // Plus a fan-triangulated recessed inner cavity disk that scales & conforms to the lip contour.
  const ringCount = radialSegments;
  const vertCount = ringCount * tubeSegments;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const nextI = (i + 1) % ringCount;
    for (let j = 0; j < tubeSegments; j++) {
      const nextJ = (j + 1) % tubeSegments;
      const a = i * tubeSegments + j;
      const b = nextI * tubeSegments + j;
      const c = nextI * tubeSegments + nextJ;
      const d = i * tubeSegments + nextJ;
      indices.push(a, b, d, b, c, d);
    }
  }

  const lipGeometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  lipGeometry.setAttribute('position', posAttr);
  lipGeometry.setAttribute('normal', normAttr);
  lipGeometry.setIndex(indices);

  // Inner mouth cavity fan (center vertex + ringCount perimeter vertices)
  const cavPositions = new Float32Array((ringCount + 1) * 3);
  const cavNormals = new Float32Array((ringCount + 1) * 3);
  const cavIndices: number[] = [];
  for (let i = 0; i < ringCount; i++) {
    const nextI = (i + 1) % ringCount;
    cavIndices.push(0, 1 + i, 1 + nextI);
  }
  const cavityGeometry = new THREE.BufferGeometry();
  const cavPosAttr = new THREE.BufferAttribute(cavPositions, 3);
  cavPosAttr.setUsage(THREE.DynamicDrawUsage);
  const cavNormAttr = new THREE.BufferAttribute(cavNormals, 3);
  cavityGeometry.setAttribute('position', cavPosAttr);
  cavityGeometry.setAttribute('normal', cavNormAttr);
  cavityGeometry.setIndex(cavIndices);

  // Pre-allocated scratch arrays for centerline points & tangents (zero heap churn)
  const cx = new Float32Array(ringCount);
  const cy = new Float32Array(ringCount);
  const cz = new Float32Array(ringCount);

  const update = (p: {
    width: number;
    smile: number;
    openAmount: number;
    roundness: number;
    skewZ: number;
    thickness: number;
    curveDepth: number;
  }) => {
    const w = THREE.MathUtils.clamp(p.width, 0.02, 0.18);
    const open = THREE.MathUtils.clamp(p.openAmount, 0, 1);
    const round = THREE.MathUtils.clamp(p.roundness, 0, 1);
    const smile = THREE.MathUtils.clamp(p.smile, -1.5, 1.6);
    const skew = THREE.MathUtils.clamp(p.skewZ, -0.35, 0.35);
    const thick = Math.max(0.0025, p.thickness);
    const depth = p.curveDepth;

    // Effective X radius compresses slightly on "O" rounding
    const rx = w * (1 - round * 0.38);
    // Compact vertical opening height so speaking keeps the minimal aesthetic cleanly
    const ry = 0.0004 + open * w * (0.34 + round * 0.22);

    // Centerline: parameter u in [-1, +1] around top half (0..PI) and bottom half (PI..2PI)
    for (let i = 0; i < ringCount; i++) {
      const theta = (i / ringCount) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // X follows cosine across mouth span
      const px = cosT * rx;
      const xNorm = px / Math.max(0.001, rx); // -1..+1

      // Crisp small U-arc smile/downturn matching Reference Image 1
      const archLift = smile * (xNorm * xNorm - 0.56) * 0.025 + xNorm * skew * 0.014;

      // D-shape flattening on upper lip when smiling + open, vs circular when rounded 'O'
      const isUpper = sinT >= 0;
      const upperFlatten = isUpper && smile > 0.25 && round < 0.5 ? 0.52 * (1 - round) : 1.0;
      const py = sinT * ry * upperFlatten + archLift;

      // Wrap nicely along spherical face curvature
      const pz = -(xNorm * xNorm) * depth - (open * 0.002);

      cx[i] = px;
      cy[i] = py;
      cz[i] = pz;
    }

    // Build Frenet-like ring cross sections along centerline
    for (let i = 0; i < ringCount; i++) {
      const prev = (i - 1 + ringCount) % ringCount;
      const next = (i + 1) % ringCount;
      let tx = cx[next] - cx[prev];
      let ty = cy[next] - cy[prev];
      const tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen;
      ty /= tLen;
      // Normal in XY plane perpendicular to tangent pointing outward from mouth center
      const nx = ty;
      const ny = -tx;

      // Taper thickness gently at outer corners when closed smile
      const cornerFactor = 0.78 + 0.22 * Math.abs(Math.sin((i / ringCount) * Math.PI * 2));
      const rLocal = thick * (open > 0.12 ? 0.85 + cornerFactor * 0.16 : cornerFactor);

      for (let j = 0; j < tubeSegments; j++) {
        const phi = (j / tubeSegments) * Math.PI * 2;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const vIdx = (i * tubeSegments + j) * 3;
        const ox = nx * cosP;
        const oy = ny * cosP;
        const oz = sinP;

        positions[vIdx] = cx[i] + ox * rLocal;
        positions[vIdx + 1] = cy[i] + oy * rLocal;
        positions[vIdx + 2] = cz[i] + oz * rLocal * 0.88;

        normals[vIdx] = ox;
        normals[vIdx + 1] = oy;
        normals[vIdx + 2] = oz;
      }

      // Cavity perimeter vertex slightly recessed behind lip center
      const cIdx = (1 + i) * 3;
      cavPositions[cIdx] = cx[i] * 0.94;
      cavPositions[cIdx + 1] = cy[i] * 0.94;
      cavPositions[cIdx + 2] = cz[i] - 0.004;
      cavNormals[cIdx] = 0;
      cavNormals[cIdx + 1] = 0;
      cavNormals[cIdx + 2] = 1;
    }

    // Cavity center vertex
    cavPositions[0] = 0;
    cavPositions[1] = smile * -0.003;
    cavPositions[2] = -0.006;
    cavNormals[0] = 0;
    cavNormals[1] = 0;
    cavNormals[2] = 1;

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    cavPosAttr.needsUpdate = true;
  };

  // Initialize to neutral resting minimal curved smile matching Image 1
  update({
    width: 0.056,
    smile: 0.96,
    openAmount: 0,
    roundness: 0,
    skewZ: 0,
    thickness: 0.0054,
    curveDepth: 0.0075,
  });

  lipGeometry.computeBoundingSphere();
  cavityGeometry.computeBoundingSphere();

  return { lipGeometry, cavityGeometry, update };
}
