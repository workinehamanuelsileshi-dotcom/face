import * as THREE from 'three';
import {
  ExplainerSubjectDomain,
  PresentationMode,
  PresentationPayload,
  PresentationSource,
  PresentationViewType,
  ResearchPhase,
  SpatialAnchorKind,
  SpatialAnchorTarget,
  SpatialSelectionInfo,
  Theme,
} from '../types';
import {
  buildSpatialPanelAssembly,
  createSharedPbrPalette,
  InteractiveChart3DAssembly,
  InteractiveDiagram3DAssembly,
  InteractiveKnowledgeGraph3DAssembly,
  SharedPbrPalette,
  SPATIAL_PALETTE,
  SpatialPanelAssembly,
} from '../engines/InteractiveGeometryEngine';
import { ThreeDExplanationEngine } from '../engines/ThreeDExplanationEngine';
import { SpatialLayoutController } from './SpatialLayoutController';
import { InteractiveSceneTargets } from './ThreeDObjectInteractionController';

export interface SpatialInterfaceUpdateInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  theme: Theme;
  researchPhase: ResearchPhase;
  activeView: PresentationViewType;
  presentation: PresentationPayload | null;
  discoveredSources: PresentationSource[];
  activeTargetId: string | null;
  compareTargetId: string | null;
  hoveredTargetId: string | null;
  activeProcessStepIndex: number;
  connectionPairs: Array<[string, string]>;
  handWorldPos: THREE.Vector3 | null;
  handTetherActive: boolean;
  simulationParams?: Record<string, number>;
  exploded?: boolean;
  isolatedObjectId?: string | null;
  hiddenObjectIds?: Set<string>;
  viewportWidth: number;
  reducedMotion: boolean;
  maxAnisotropy: number;
}

const ARC_SAMPLES = 18;

/**
 * Manages all true 3D objects inside the shared Three.js laboratory environment:
 * - Precision calibrated stage rings beneath the robot
 * - Beveled 3D titanium & frosted-glass Spatial Panels (draggable & selectable)
 * - Real 3D extruded Bar Chart plinth (animates to actual data, selectable bars)
 * - Real 3D Connected Diagram / Research Graph (animated conduits, selectable nodes)
 * - Subject-specific 3D Explainer Models (Physics, Math, Tech, Biology, Business, Research)
 * - Dynamic connection filaments & active hand-to-target filament
 */
export class SpatialInterfaceController {
  readonly group = new THREE.Group();
  readonly layoutCtrl = new SpatialLayoutController();

  private shared: SharedPbrPalette;
  private ringGroup = new THREE.Group();
  private innerRingMat!: THREE.MeshBasicMaterial;
  private midRingMat!: THREE.MeshBasicMaterial;
  private outerArcMat!: THREE.LineBasicMaterial;
  private ringReveal = 0;

  private panels: SpatialPanelAssembly[] = [];
  private chart3D: InteractiveChart3DAssembly;
  private diagram3D: InteractiveDiagram3DAssembly;
  private explainer3D: ThreeDExplanationEngine;
  private knowledgeGraph3D: InteractiveKnowledgeGraph3DAssembly;

  private connectionLines: Array<{
    line: THREE.Line;
    mat: THREE.LineBasicMaterial;
    positions: Float32Array;
    pulseMesh: THREE.Mesh;
  }> = [];
  private handTetherLine!: THREE.Line;
  private handTetherMat!: THREE.LineBasicMaterial;
  private handTetherPositions!: Float32Array;

  private geometriesToDispose: THREE.BufferGeometry[] = [];
  private materialsToDispose: THREE.Material[] = [];

  private tmpPos = new THREE.Vector3();
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpConnA = new THREE.Vector3();
  private tmpConnB = new THREE.Vector3();
  private lastAnchorSignature = '';
  private activeAnchors: SpatialAnchorTarget[] = [];

  constructor(maxAnisotropy: number) {
    this.group.name = 'SpatialResearchLaboratory3D';
    this.shared = createSharedPbrPalette();

    this.buildStageRings();
    this.buildPanelSlots(maxAnisotropy);
    this.buildConnectionLines();

    this.chart3D = new InteractiveChart3DAssembly(this.shared, maxAnisotropy);
    this.diagram3D = new InteractiveDiagram3DAssembly(this.shared);
    this.explainer3D = new ThreeDExplanationEngine(this.shared);
    this.knowledgeGraph3D = new InteractiveKnowledgeGraph3DAssembly(this.shared);

    this.group.add(
      this.chart3D.group,
      this.diagram3D.group,
      this.explainer3D.group,
      this.knowledgeGraph3D.group
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometriesToDispose.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materialsToDispose.push(m);
    return m;
  }

  private buildStageRings(): void {
    this.ringGroup.position.set(0, 0.004, -0.02);
    this.group.add(this.ringGroup);

    const innerGeo = this.trackGeo(new THREE.RingGeometry(0.58, 0.594, 64));
    innerGeo.rotateX(-Math.PI / 2);
    this.innerRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: SPATIAL_PALETTE.cyan,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const innerRing = new THREE.Mesh(innerGeo, this.innerRingMat);
    innerRing.renderOrder = 1;

    const midGeo = this.trackGeo(new THREE.RingGeometry(0.92, 0.934, 72));
    midGeo.rotateX(-Math.PI / 2);
    this.midRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: SPATIAL_PALETTE.electricBlue,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const midRing = new THREE.Mesh(midGeo, this.midRingMat);
    midRing.renderOrder = 1;

    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = -Math.PI * 0.82 + (i / 48) * (Math.PI * 0.64);
      arcPts.push(new THREE.Vector3(Math.sin(a) * 1.24, 0.002, Math.cos(a) * -1.24));
    }
    const arcGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(arcPts));
    this.outerArcMat = this.trackMat(
      new THREE.LineBasicMaterial({
        color: SPATIAL_PALETTE.cyanBright,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const outerArc = new THREE.Line(arcGeo, this.outerArcMat);
    outerArc.renderOrder = 1;

    this.ringGroup.add(innerRing, midRing, outerArc);
    this.ringGroup.visible = false;
  }

  private buildPanelSlots(maxAnisotropy: number): void {
    const borderPts = [
      new THREE.Vector3(-0.236, -0.148, 0.002),
      new THREE.Vector3(0.236, -0.148, 0.002),
      new THREE.Vector3(0.236, 0.148, 0.002),
      new THREE.Vector3(-0.236, 0.148, 0.002),
    ];
    const borderGeo = this.trackGeo(new THREE.BufferGeometry().setFromPoints(borderPts));

    for (let i = 0; i < 4; i++) {
      const pose = this.layoutCtrl.getDefaultPanelPose(i, this.tmpPos);
      const panel = buildSpatialPanelAssembly(
        this.shared,
        i,
        pose.side,
        maxAnisotropy,
        borderGeo
      );
      panel.group.position.copy(this.tmpPos);
      panel.group.rotation.y = pose.rotY;
      this.group.add(panel.group);
      this.panels.push(panel);
    }
  }

  private buildConnectionLines(): void {
    for (let i = 0; i < 4; i++) {
      const positions = new Float32Array((ARC_SAMPLES + 1) * 3);
      const geo = this.trackGeo(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = this.trackMat(
        new THREE.LineBasicMaterial({
          color: SPATIAL_PALETTE.cyanBright,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 3;
      line.visible = false;
      line.frustumCulled = false;
      const pulseMesh = new THREE.Mesh(this.shared.pulseSphereGeo, this.shared.cyanAccentMat);
      pulseMesh.visible = false;
      pulseMesh.scale.setScalar(0.85);
      this.group.add(line, pulseMesh);
      this.connectionLines.push({ line, mat, positions, pulseMesh });
    }

    this.handTetherPositions = new Float32Array((ARC_SAMPLES + 1) * 3);
    const tetherGeo = this.trackGeo(new THREE.BufferGeometry());
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(this.handTetherPositions, 3));
    this.handTetherMat = this.trackMat(
      new THREE.LineBasicMaterial({
        color: SPATIAL_PALETTE.cyanBright,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.handTetherLine = new THREE.Line(tetherGeo, this.handTetherMat);
    this.handTetherLine.renderOrder = 3;
    this.handTetherLine.visible = false;
    this.handTetherLine.frustumCulled = false;
    this.group.add(this.handTetherLine);
  }

  private cardToAnchor(
    card: PresentationPayload['cards'][number],
    slotIndex: number,
    side: 'left' | 'right',
    sources: PresentationSource[]
  ): SpatialAnchorTarget {
    const category =
      card.cardCategory ||
      (card.kind === 'statistics'
        ? 'data'
        : card.kind === 'comparison'
        ? 'comparison'
        : card.kind === 'sources' || card.kind === 'evidence'
        ? 'source'
        : card.kind === 'conclusion'
        ? 'summary'
        : card.kind === 'concept' || card.kind === 'process'
        ? 'concept'
        : 'research');

    const anchorKind: SpatialAnchorKind =
      category === 'data'
        ? 'chart'
        : category === 'comparison'
        ? 'comparison'
        : category === 'source'
        ? 'source'
        : 'card';

    const linkedSource =
      card.sourceIndices && card.sourceIndices.length > 0
        ? sources[card.sourceIndices[0]]
        : undefined;

    const bulletLines = (
      card.keyPoints && card.keyPoints.length > 0
        ? card.keyPoints
        : card.processStages && card.processStages.length > 0
        ? card.processStages.map((s) => `${s.stepNumber}. ${s.title}`)
        : card.details || []
    ).slice(0, 3);

    return {
      id: card.id,
      slotIndex,
      side,
      kind: anchorKind,
      cardCategory: category,
      title: card.title,
      subtitle: card.subtitle || card.sectionType?.replace(/_/g, ' '),
      summarySnippet: card.summary,
      bulletLines,
      metricItems: card.metrics?.slice(0, 2).map((m) => ({
        label: m.label,
        value: m.value,
        delta: m.delta,
      })),
      metricBadge: card.metrics?.[0]?.value,
      sourceLabel: linkedSource?.publisher || linkedSource?.title,
      status: card.verification,
      connectedToId: card.connectsToCardIds?.[0],
    };
  }

  private buildAnchorsFromState(
    presentation: PresentationPayload | null,
    sources: PresentationSource[],
    phase: ResearchPhase
  ): SpatialAnchorTarget[] {
    const anchors: SpatialAnchorTarget[] = [];

    if (presentation) {
      if (presentation.cards[0]) {
        anchors.push(this.cardToAnchor(presentation.cards[0], 0, 'left', presentation.sources));
      }

      if (presentation.news?.[0]) {
        const n = presentation.news[0];
        anchors.push({
          id: n.id,
          slotIndex: 1,
          side: 'right',
          kind: 'news',
          cardCategory: 'research',
          title: n.headline,
          subtitle: n.publisher,
          summarySnippet: n.summary,
          bulletLines: n.confirmedFacts.slice(0, 2),
          sourceLabel: n.publishedDate || n.publisher,
          status: 'verified',
        });
      } else if (presentation.cards[1]) {
        anchors.push(this.cardToAnchor(presentation.cards[1], 1, 'right', presentation.sources));
      }

      if (presentation.comparison && anchors.every((a) => a.id !== presentation.comparison!.id)) {
        const firstRow = presentation.comparison.rows[0];
        anchors.push({
          id: presentation.comparison.id,
          slotIndex: 2,
          side: 'left',
          kind: 'comparison',
          cardCategory: 'comparison',
          title: presentation.comparison.title,
          subtitle: `${presentation.comparison.columns[0]} vs ${presentation.comparison.columns[1]}`,
          comparisonPair: [
            presentation.comparison.columns[0],
            presentation.comparison.columns[1],
          ],
          bulletLines: firstRow
            ? [
                `${firstRow.attribute}: ${firstRow.values[0] || '—'} vs ${firstRow.values[1] || '—'}`,
              ]
            : undefined,
          summarySnippet: presentation.comparison.summary,
          status: 'verified',
        });
      } else if (presentation.cards[2]) {
        anchors.push(this.cardToAnchor(presentation.cards[2], 2, 'left', presentation.sources));
      }

      if (presentation.news?.[1]) {
        const n = presentation.news[1];
        anchors.push({
          id: n.id,
          slotIndex: 3,
          side: 'right',
          kind: 'news',
          cardCategory: 'research',
          title: n.headline,
          subtitle: n.publisher,
          summarySnippet: n.summary,
          bulletLines: n.confirmedFacts.slice(0, 2),
          sourceLabel: n.publishedDate || n.publisher,
          status: 'verified',
        });
      } else if (presentation.cards[3]) {
        anchors.push(this.cardToAnchor(presentation.cards[3], 3, 'right', presentation.sources));
      } else if (presentation.sources.length > 0) {
        anchors.push({
          id: 'sources_anchor',
          slotIndex: 3,
          side: 'right',
          kind: 'source',
          cardCategory: 'source',
          title: `${presentation.sources.length} Verified Sources`,
          subtitle: 'Grounded Citations',
          bulletLines: presentation.sources
            .slice(0, 3)
            .map((s) => `${s.publisher ? `${s.publisher}: ` : ''}${s.title}`),
          status: presentation.dataStatus.mode === 'live-search' ? 'verified' : 'estimate',
        });
      }

      return anchors;
    }

    if (sources.length > 0) {
      sources.slice(0, 4).forEach((src, i) => {
        anchors.push({
          id: `src_${i}`,
          slotIndex: i,
          side: i % 2 === 0 ? 'left' : 'right',
          kind: 'source',
          cardCategory: 'source',
          title: src.title,
          subtitle: src.publisher || 'Live source',
          sourceLabel: src.publishedDate || src.publisher,
          status: 'verified',
        });
      });
    } else if (phase === 'understanding' || phase === 'investigation') {
      anchors.push({
        id: 'probe_right',
        slotIndex: 1,
        side: 'right',
        kind: 'source',
        cardCategory: 'research',
        title: phase === 'understanding' ? 'Framing Spatial Scope' : 'Scanning Live Sources',
        subtitle: 'Spatial presenter staging',
        status: 'estimate',
      });
    }

    return anchors;
  }

  private wrapLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
  ): string[] {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines.slice(0, maxLines);
  }

  private drawPanelTexture(
    panel: SpatialPanelAssembly,
    anchor: SpatialAnchorTarget,
    isActive: boolean,
    isCompared: boolean,
    isHovered: boolean,
    theme: Theme
  ): void {
    const renderKey = `${anchor.id}|${anchor.cardCategory || ''}|${anchor.title}|${
      anchor.summarySnippet || ''
    }|${(anchor.bulletLines || []).join(';')}|${anchor.metricBadge || ''}|${isActive}|${isCompared}|${isHovered}|${theme}`;
    if (panel.lastRenderKey === renderKey) return;
    panel.lastRenderKey = renderKey;

    const { ctx, canvas } = panel;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cat = anchor.cardCategory || 'research';
    let accent = SPATIAL_PALETTE.electricBlue;
    let accentMat = this.shared.blueAccentMat;
    let kindLabel = 'RESEARCH';

    if (anchor.kind === 'news') {
      accent = SPATIAL_PALETTE.electricBlue;
      accentMat = this.shared.blueAccentMat;
      kindLabel = 'NEWS BRIEF';
    } else if (cat === 'data' || anchor.kind === 'chart') {
      accent = SPATIAL_PALETTE.cyanBright;
      accentMat = this.shared.cyanAccentMat;
      kindLabel = 'DATA CARD';
    } else if (cat === 'comparison' || anchor.kind === 'comparison') {
      accent = SPATIAL_PALETTE.violet;
      accentMat = this.shared.violetAccentMat;
      kindLabel = 'COMPARISON';
    } else if (cat === 'concept') {
      accent = SPATIAL_PALETTE.cyan;
      accentMat = this.shared.cyanAccentMat;
      kindLabel = 'CONCEPT';
    } else if (cat === 'summary') {
      accent = SPATIAL_PALETTE.teal;
      accentMat = this.shared.tealAccentMat;
      kindLabel = 'SUMMARY';
    } else if (cat === 'source' || anchor.kind === 'source') {
      accent = SPATIAL_PALETTE.teal;
      accentMat = this.shared.tealAccentMat;
      kindLabel = 'SOURCES';
    }

    if (anchor.status === 'estimate' && cat === 'research') {
      accent = SPATIAL_PALETTE.amber;
      accentMat = this.shared.amberAccentMat;
    }

    panel.accentBarMesh.material = isCompared
      ? this.shared.violetAccentMat
      : isActive || isHovered
      ? this.shared.cyanAccentMat
      : accentMat;

    // Glass card background gradient (theme-calibrated contrast)
    const r = 22;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, r);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    if (theme === 'light' && !isActive && !isHovered) {
      grad.addColorStop(0, 'rgba(13, 24, 42, 0.94)');
      grad.addColorStop(1, 'rgba(18, 34, 58, 0.97)');
    } else {
      grad.addColorStop(
        0,
        isActive || isHovered ? 'rgba(16, 36, 66, 0.97)' : 'rgba(10, 22, 40, 0.92)'
      );
      grad.addColorStop(1, 'rgba(8, 17, 32, 0.96)');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle specular top edge line inside glass face
    ctx.strokeStyle = isCompared
      ? 'rgba(124, 58, 237, 0.55)'
      : isActive || isHovered
      ? 'rgba(34, 211, 238, 0.6)'
      : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top Header Row: Category + Verification + Highlight Indicator
    ctx.fillStyle = isCompared ? SPATIAL_PALETTE.violet : accent;
    ctx.fillRect(32, 30, isActive ? 44 : 28, 5);

    ctx.font = '700 17px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillStyle = isCompared ? '#C4B5FD' : accent;
    ctx.fillText(isCompared ? 'COMPARE PAIR' : kindLabel, 88, 38);

    if (anchor.metricBadge) {
      ctx.font = '700 24px JetBrains Mono, monospace';
      ctx.fillStyle = SPATIAL_PALETTE.white;
      ctx.textAlign = 'right';
      ctx.fillText(anchor.metricBadge.slice(0, 14), w - 32, 42);
      ctx.textAlign = 'left';
    } else if (anchor.status === 'verified') {
      ctx.font = '600 15px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.fillStyle = SPATIAL_PALETTE.teal;
      ctx.textAlign = 'right';
      ctx.fillText('VERIFIED', w - 32, 38);
      ctx.textAlign = 'left';
    }

    // Main Title (2 crisp lines max)
    ctx.font = '700 29px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillStyle = SPATIAL_PALETTE.white;
    const titleLines = this.wrapLines(ctx, anchor.title, w - 66, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, 32, 92 + idx * 36);
    });
    let cursorY = 92 + titleLines.length * 36 + 8;

    // Type-Specific Real-Data Card Body
    if (cat === 'data' && anchor.metricItems && anchor.metricItems.length > 0) {
      const cols = anchor.metricItems.slice(0, 2);
      const colW = (w - 84) / cols.length;
      cols.forEach((m, idx) => {
        const bx = 32 + idx * (colW + 20);
        ctx.fillStyle = 'rgba(30, 51, 84, 0.55)';
        ctx.beginPath();
        ctx.roundRect(bx, cursorY, colW, 108, 12);
        ctx.fill();

        ctx.font = '500 16px Plus Jakarta Sans, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(m.label.slice(0, 22), bx + 14, cursorY + 28);

        ctx.font = '700 30px JetBrains Mono, monospace';
        ctx.fillStyle = SPATIAL_PALETTE.cyanBright;
        ctx.fillText(m.value.slice(0, 14), bx + 14, cursorY + 68);

        if (m.delta) {
          ctx.font = '600 16px JetBrains Mono, monospace';
          ctx.fillStyle = SPATIAL_PALETTE.teal;
          ctx.fillText(m.delta.slice(0, 12), bx + 14, cursorY + 94);
        }
      });
    } else if (cat === 'comparison' && anchor.comparisonPair) {
      const halfW = (w - 84) / 2;
      anchor.comparisonPair.forEach((colName, idx) => {
        const bx = 32 + idx * (halfW + 20);
        ctx.fillStyle =
          idx === 0 ? 'rgba(37, 99, 235, 0.2)' : 'rgba(124, 58, 237, 0.2)';
        ctx.beginPath();
        ctx.roundRect(bx, cursorY, halfW, 56, 10);
        ctx.fill();
        ctx.font = '600 19px Plus Jakarta Sans, system-ui, sans-serif';
        ctx.fillStyle = SPATIAL_PALETTE.white;
        ctx.fillText(colName.slice(0, 18), bx + 14, cursorY + 34);
      });
      cursorY += 78;
      if (anchor.bulletLines?.[0]) {
        ctx.font = '400 19px Plus Jakarta Sans, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
        const lines = this.wrapLines(ctx, anchor.bulletLines[0], w - 66, 2);
        lines.forEach((l, i) => ctx.fillText(l, 32, cursorY + i * 26));
      }
    } else if (anchor.bulletLines && anchor.bulletLines.length > 0) {
      ctx.font = '400 19px Plus Jakarta Sans, system-ui, sans-serif';
      anchor.bulletLines.slice(0, 3).forEach((b, idx) => {
        const y = cursorY + 14 + idx * 36;
        if (y > h - 54) return;
        ctx.fillStyle = accent;
        ctx.fillText('—', 32, y);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
        const clipped = this.wrapLines(ctx, b, w - 92, 1)[0] || '';
        ctx.fillText(clipped, 58, y);
      });
    } else if (anchor.summarySnippet) {
      ctx.font = '400 20px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
      const bodyLines = this.wrapLines(ctx, anchor.summarySnippet, w - 66, 3);
      bodyLines.forEach((line, idx) => {
        ctx.fillText(line, 32, cursorY + 14 + idx * 29);
      });
    }

    // Real Context Footer (Subtitle / Source attribution, never placeholder bars)
    const footerText = anchor.sourceLabel || anchor.subtitle || '';
    if (footerText) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(32, h - 54);
      ctx.lineTo(w - 32, h - 54);
      ctx.stroke();

      ctx.font = '500 16px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(footerText.slice(0, 46), 32, h - 26);
    }

    panel.borderMat.color.set(
      isCompared
        ? SPATIAL_PALETTE.violet
        : isActive || isHovered
        ? SPATIAL_PALETTE.cyanBright
        : accent
    );
    panel.texture.needsUpdate = true;
  }

  private writeArcPositions(
    buffer: Float32Array,
    a: THREE.Vector3,
    b: THREE.Vector3,
    archHeight: number
  ): void {
    for (let i = 0; i <= ARC_SAMPLES; i++) {
      const t = i / ARC_SAMPLES;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * archHeight;
      const z = a.z + (b.z - a.z) * t - Math.sin(t * Math.PI) * 0.08;
      const o = i * 3;
      buffer[o] = x;
      buffer[o + 1] = y;
      buffer[o + 2] = z;
    }
  }

  rotateModel(modelId: string, deltaYaw: number, deltaPitch: number): void {
    if (modelId === 'diagram_3d') {
      this.diagram3D.rotateBy(deltaYaw);
    } else if (modelId === 'knowledge_graph_3d' || modelId === 'knowledge_graph') {
      this.knowledgeGraph3D.rotateBy(deltaYaw, deltaPitch);
    } else if (modelId.startsWith('chart') || modelId === 'statistics') {
      this.chart3D.rotateBy(deltaYaw);
    } else {
      this.explainer3D.rotateBy(deltaYaw, deltaPitch);
    }
  }

  resetLayoutAndRotations(): void {
    this.layoutCtrl.resetOffsets();
    this.chart3D.resetRotation();
    this.diagram3D.resetRotation();
    this.explainer3D.resetRotation();
    this.knowledgeGraph3D.resetRotation();
  }

  getExplainerDomain(): ExplainerSubjectDomain {
    return this.explainer3D.getDomain();
  }

  getSelectableObjectsList(): SpatialSelectionInfo[] {
    const out: SpatialSelectionInfo[] = [];
    for (const p of this.panels) {
      if (p.group.visible && p.colliderMesh.userData.spatialSelection) {
        out.push(p.colliderMesh.userData.spatialSelection as SpatialSelectionInfo);
      }
    }
    if (this.chart3D.group.visible) {
      out.push(...this.chart3D.getSelections());
    }
    if (this.diagram3D.group.visible) {
      out.push(...this.diagram3D.getSelections());
    }
    if (this.explainer3D.group.visible) {
      out.push(...this.explainer3D.getSelections());
    }
    if (this.knowledgeGraph3D.group.visible) {
      out.push(...this.knowledgeGraph3D.getSelections());
    }
    return out;
  }

  getInteractiveTargets(): InteractiveSceneTargets {
    return {
      panelColliders: this.panels
        .filter((p) => p.group.visible)
        .map((p) => p.colliderMesh),
      chartColliders: this.chart3D.group.visible ? this.chart3D.interactiveMeshes : [],
      diagramColliders: this.diagram3D.group.visible
        ? this.diagram3D.interactiveMeshes
        : [],
      explainerColliders: this.explainer3D.group.visible
        ? this.explainer3D.interactiveMeshes
        : [],
      graphColliders: this.knowledgeGraph3D.group.visible
        ? this.knowledgeGraph3D.interactiveMeshes
        : [],
    };
  }

  getInteractiveMeshes(): THREE.Object3D[] {
    const t = this.getInteractiveTargets();
    return [
      ...t.explainerColliders,
      ...t.graphColliders,
      ...t.chartColliders,
      ...t.diagramColliders,
      ...t.panelColliders,
    ];
  }

  /**
   * Resolves the exact 3D world position of any active panel, chart bar, diagram node,
   * knowledge graph node, or Explainer model sub-part so the robot physically points and gazes accurately.
   */
  getAnchorWorldPosition(
    targetId: string | null,
    sideFallback: 'left' | 'right' | 'center',
    out: THREE.Vector3
  ): boolean {
    if (targetId) {
      if (this.explainer3D.group.visible) {
        const expMatch = this.explainer3D
          .getSelections()
          .find((s) => s.id === targetId || targetId.startsWith('exp_'));
        if (expMatch || targetId === 'explainer_model') {
          return this.explainer3D.getPartWorldPosition(targetId, out);
        }
      }
      if (this.knowledgeGraph3D.group.visible) {
        const gMatch = this.knowledgeGraph3D.getSelections().find((s) => s.id === targetId);
        if (gMatch || targetId === 'knowledge_graph_3d') {
          return this.knowledgeGraph3D.getNodeWorldPosition(targetId, out);
        }
      }
      if (this.chart3D.group.visible) {
        const match = this.chart3D.getSelections().find((s) => s.id === targetId);
        if (match) return this.chart3D.getBarWorldPosition(targetId, out);
      }
      if (this.diagram3D.group.visible) {
        const match = this.diagram3D.getSelections().find((s) => s.id === targetId);
        if (match) return this.diagram3D.getNodeWorldPosition(targetId, out);
      }
    }

    let panel = targetId
      ? this.panels.find((s) => s.group.visible && s.anchor?.id === targetId)
      : undefined;
    if (!panel && sideFallback !== 'center') {
      panel = this.panels.find((s) => s.group.visible && s.side === sideFallback);
    }
    if (!panel) {
      panel = this.panels.find((s) => s.group.visible);
    }
    if (panel) {
      out.copy(panel.group.position);
      return true;
    }

    if (this.explainer3D.group.visible) {
      return this.explainer3D.getPartWorldPosition(null, out);
    }
    if (this.knowledgeGraph3D.group.visible) {
      return this.knowledgeGraph3D.getNodeWorldPosition(null, out);
    }
    if (this.chart3D.group.visible) {
      return this.chart3D.getBarWorldPosition(null, out);
    }

    out.set(sideFallback === 'left' ? -0.88 : 0.88, 1.24, -0.34);
    return false;
  }

  update(input: SpatialInterfaceUpdateInput): void {
    const {
      dt,
      elapsed,
      mode,
      theme,
      researchPhase,
      activeView,
      presentation,
      discoveredSources,
      activeTargetId,
      compareTargetId,
      hoveredTargetId,
      activeProcessStepIndex,
      connectionPairs,
      handWorldPos,
      handTetherActive,
      simulationParams,
      exploded,
      isolatedObjectId,
      hiddenObjectIds,
      viewportWidth,
      reducedMotion,
    } = input;

    const labVisible =
      mode === 'intelligence' ||
      (researchPhase !== 'idle' && researchPhase !== 'followup');

    // 1. Floor telemetry rings
    this.ringReveal = THREE.MathUtils.damp(
      this.ringReveal,
      labVisible ? 1 : 0,
      reducedMotion ? 20 : 5.5,
      dt
    );

    if (this.ringReveal < 0.01) {
      this.ringGroup.visible = false;
    } else {
      this.ringGroup.visible = true;
      const themeAlphaBoost = theme === 'dark' ? 1.0 : 0.65;
      this.innerRingMat.opacity = 0.24 * this.ringReveal * themeAlphaBoost;
      this.midRingMat.opacity = 0.16 * this.ringReveal * themeAlphaBoost;
      this.outerArcMat.opacity = 0.28 * this.ringReveal * themeAlphaBoost;
      const s = 0.72 + 0.28 * this.ringReveal;
      this.ringGroup.scale.set(s, 1, s);
      if (!reducedMotion) {
        this.ringGroup.rotation.y = Math.sin(elapsed * 0.22) * 0.06;
      }
    }

    // 2. Rebuild anchor mapping when payload/sources/phase change
    const signature = `${labVisible}|${researchPhase}|${presentation?.id || ''}|${
      presentation?.cards.length || 0
    }|${discoveredSources.length}`;
    if (signature !== this.lastAnchorSignature) {
      this.lastAnchorSignature = signature;
      this.activeAnchors = labVisible
        ? this.buildAnchorsFromState(presentation, discoveredSources, researchPhase)
        : [];
      for (const panel of this.panels) {
        panel.anchor =
          this.activeAnchors.find((a) => a.slotIndex === panel.slotIndex) || null;
      }
    }

    // 3. Update 3D Beveled Panels with staggered reveal, damped Z-pop, focus tilt & lighting
    for (const panel of this.panels) {
      const anchor = panel.anchor;
      const isHiddenByUser = Boolean(anchor && hiddenObjectIds?.has(anchor.id));
      const isIsolatedOut = Boolean(
        isolatedObjectId &&
          anchor &&
          isolatedObjectId !== anchor.id &&
          this.panels.some((p) => p.anchor?.id === isolatedObjectId)
      );
      const shouldShow = labVisible && Boolean(anchor) && !isHiddenByUser && !isIsolatedOut;
      const dampSpeed = reducedMotion ? 20 : Math.max(4.4, 6.4 - panel.slotIndex * 0.45);
      panel.revealScale = THREE.MathUtils.damp(
        panel.revealScale,
        shouldShow ? 1 : 0,
        dampSpeed,
        dt
      );

      if (panel.revealScale < 0.015 || !anchor) {
        panel.group.visible = false;
        panel.focusPop = 0;
        continue;
      }

      panel.group.visible = true;
      const isActive =
        activeTargetId === anchor.id ||
        (activeTargetId === null && panel.slotIndex === 0);
      const isCompared = compareTargetId === anchor.id;
      const isHovered = hoveredTargetId === anchor.id;

      this.drawPanelTexture(panel, anchor, isActive, isCompared, isHovered, theme);

      const targetPop = isHovered ? 0.125 : isActive || isCompared ? 0.095 : 0;
      panel.focusPop = THREE.MathUtils.damp(
        panel.focusPop,
        targetPop,
        reducedMotion ? 20 : 9,
        dt
      );

      const targetScale =
        (0.82 + 0.18 * panel.revealScale) *
        (isHovered ? 1.065 : isActive || isCompared ? 1.04 : 1);
      panel.currentScaleMult = THREE.MathUtils.damp(
        panel.currentScaleMult,
        targetScale,
        reducedMotion ? 20 : 9.5,
        dt
      );

      const pose = this.layoutCtrl.getDefaultPanelPose(panel.slotIndex, this.tmpPos);
      const floatY = reducedMotion
        ? 0
        : Math.sin(elapsed * 1.15 + panel.slotIndex * 1.35) * 0.013;
      const entranceLift = (1 - panel.revealScale) * -0.055;

      panel.group.position.set(
        this.tmpPos.x,
        this.tmpPos.y + floatY + entranceLift,
        this.tmpPos.z + panel.focusPop
      );
      const focusYawShift =
        (isActive || isHovered || isCompared) && panel.side === 'left'
          ? -0.08
          : (isActive || isHovered || isCompared) && panel.side === 'right'
          ? 0.08
          : 0;
      panel.group.rotation.y = THREE.MathUtils.damp(
        panel.group.rotation.y,
        pose.rotY + focusYawShift,
        8,
        dt
      );
      panel.group.scale.setScalar(panel.currentScaleMult);

      panel.frameMat.emissive.set(
        isCompared ? SPATIAL_PALETTE.violet : SPATIAL_PALETTE.cyan
      );
      panel.frameMat.emissiveIntensity = THREE.MathUtils.damp(
        panel.frameMat.emissiveIntensity,
        isHovered ? 0.36 : isActive || isCompared ? 0.24 : 0.02,
        10,
        dt
      );
      panel.shadowMat.opacity =
        panel.revealScale * (isActive || isHovered ? 0.32 : 0.18);

      const selInfo: SpatialSelectionInfo = {
        id: anchor.id,
        kind: anchor.kind === 'news' ? 'news_panel' : 'panel',
        label: anchor.title,
        subtitle: anchor.subtitle,
        detail: anchor.summarySnippet || anchor.subtitle,
        metricValue: anchor.metricBadge,
      };
      panel.colliderMesh.userData.spatialSelection = selInfo;
      panel.colliderMesh.userData.spatialAnchorId = anchor.id;
      panel.colliderMesh.userData.spatialAnchorKind = anchor.kind;

      panel.faceMat.opacity =
        panel.revealScale * (isActive || isHovered || isCompared ? 0.99 : 0.91);
      panel.borderMat.opacity =
        panel.revealScale * (isActive || isHovered || isCompared ? 0.96 : 0.48);
    }

    // 4. Stage Coherent 3D Data Chart, 3D Diagram, 3D Knowledge Graph & Subject 3D Explainer Model
    const stageLayout = this.layoutCtrl.resolveStagePositions({
      presentation,
      activeView,
      viewportWidth,
    });

    this.chart3D.update({
      dt,
      elapsed,
      visible: labVisible && stageLayout.showChart3D && !hiddenObjectIds?.has('chart_3d'),
      chart: presentation?.chart,
      selectedId: activeTargetId,
      compareTargetId,
      hoveredId: hoveredTargetId,
      position: stageLayout.chartPos,
      reducedMotion,
      theme,
    });

    this.diagram3D.update({
      dt,
      elapsed,
      visible: labVisible && stageLayout.showDiagram3D && !hiddenObjectIds?.has('diagram_3d'),
      nodes: presentation?.diagram,
      selectedId: activeTargetId,
      compareTargetId,
      hoveredId: hoveredTargetId,
      activeStepIndex: activeProcessStepIndex,
      position: stageLayout.diagramPos,
      reducedMotion,
    });

    this.explainer3D.update({
      dt,
      elapsed,
      visible: labVisible && stageLayout.showExplainer3D,
      presentation,
      selectedId: activeTargetId,
      compareTargetId,
      hoveredId: hoveredTargetId,
      activeStepIndex: activeProcessStepIndex,
      position: stageLayout.explainerPos,
      reducedMotion,
      simulationParams,
      exploded,
      isolatedPartId: isolatedObjectId,
      hiddenObjectIds,
    });

    this.knowledgeGraph3D.update({
      dt,
      elapsed,
      visible: labVisible && stageLayout.showGraph3D,
      graph: presentation?.knowledgeGraph,
      selectedId: activeTargetId,
      compareTargetId,
      hoveredId: hoveredTargetId,
      hiddenObjectIds,
      isolatedObjectId,
      position: stageLayout.graphPos,
      reducedMotion,
    });

    // 5. Connection filaments & animated signal pulses (including explicit comparison/relationship pair)
    const effectivePairs: Array<[string, string]> = [];
    if (activeTargetId && compareTargetId && activeTargetId !== compareTargetId) {
      effectivePairs.push([activeTargetId, compareTargetId]);
    }
    for (const pair of connectionPairs) {
      if (effectivePairs.length >= 4) break;
      effectivePairs.push(pair);
    }

    const showConnections =
      labVisible &&
      (researchPhase === 'analysis' ||
        researchPhase === 'presentation' ||
        researchPhase === 'followup') &&
      effectivePairs.length > 0;

    this.connectionLines.forEach((conn, idx) => {
      const pair = showConnections ? effectivePairs[idx] : undefined;
      if (!pair) {
        conn.line.visible = false;
        conn.pulseMesh.visible = false;
        conn.mat.opacity = 0;
        return;
      }

      const panelA = this.panels.find((s) => s.anchor?.id === pair[0] && s.group.visible);
      const panelB = this.panels.find((s) => s.anchor?.id === pair[1] && s.group.visible);
      const hasA = panelA
        ? (this.tmpConnA.copy(panelA.group.position), true)
        : this.getAnchorWorldPosition(pair[0], 'left', this.tmpConnA);
      const hasB = panelB
        ? (this.tmpConnB.copy(panelB.group.position), true)
        : this.getAnchorWorldPosition(pair[1], 'right', this.tmpConnB);

      if (!hasA || !hasB || this.tmpConnA.distanceToSquared(this.tmpConnB) < 0.025) {
        conn.line.visible = false;
        conn.pulseMesh.visible = false;
        conn.mat.opacity = 0;
        return;
      }

      conn.line.visible = true;
      this.writeArcPositions(conn.positions, this.tmpConnA, this.tmpConnB, 0.13);
      conn.line.geometry.attributes.position.needsUpdate = true;

      const isExplicitPair =
        idx === 0 && Boolean(activeTargetId && compareTargetId && activeTargetId !== compareTargetId);
      const isActiveLink =
        isExplicitPair ||
        activeTargetId === pair[0] ||
        activeTargetId === pair[1] ||
        researchPhase === 'analysis';
      conn.mat.color.set(isExplicitPair ? SPATIAL_PALETTE.violet : SPATIAL_PALETTE.cyanBright);
      conn.mat.opacity = THREE.MathUtils.damp(
        conn.mat.opacity,
        isExplicitPair ? 0.88 : isActiveLink ? 0.62 : 0.28,
        8,
        dt
      );

      if (reducedMotion || !isActiveLink) {
        conn.pulseMesh.visible = false;
      } else {
        conn.pulseMesh.visible = true;
        const t = (elapsed * (isExplicitPair ? 0.72 : 0.48) + idx * 0.27) % 1;
        conn.pulseMesh.position.set(
          this.tmpConnA.x + (this.tmpConnB.x - this.tmpConnA.x) * t,
          this.tmpConnA.y +
            (this.tmpConnB.y - this.tmpConnA.y) * t +
            Math.sin(t * Math.PI) * 0.13,
          this.tmpConnA.z +
            (this.tmpConnB.z - this.tmpConnA.z) * t -
            Math.sin(t * Math.PI) * 0.08
        );
      }
    });

    // 6. Active Robot Hand-to-3D-Target filament
    if (labVisible && handTetherActive && handWorldPos) {
      this.getAnchorWorldPosition(activeTargetId, 'right', this.tmpVecB);
      this.handTetherLine.visible = true;
      this.tmpVecA.copy(handWorldPos);
      this.writeArcPositions(this.handTetherPositions, this.tmpVecA, this.tmpVecB, 0.08);
      this.handTetherLine.geometry.attributes.position.needsUpdate = true;
      this.handTetherMat.opacity = THREE.MathUtils.damp(
        this.handTetherMat.opacity,
        0.52,
        9,
        dt
      );
    } else {
      this.handTetherMat.opacity = THREE.MathUtils.damp(this.handTetherMat.opacity, 0, 12, dt);
      if (this.handTetherMat.opacity < 0.02) {
        this.handTetherLine.visible = false;
      }
    }
  }

  dispose(): void {
    this.chart3D.dispose();
    this.diagram3D.dispose();
    this.explainer3D.dispose();
    this.knowledgeGraph3D.dispose();
    for (const p of this.panels) {
      p.texture.dispose();
      p.faceMat.dispose();
      p.bodyMat.dispose();
      p.frameMat.dispose();
      p.shadowMat.dispose();
      p.borderMat.dispose();
      (p.colliderMesh.material as THREE.Material).dispose();
    }
    for (const g of this.geometriesToDispose) g.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    this.shared.dispose();
  }
}
