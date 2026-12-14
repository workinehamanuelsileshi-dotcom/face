import * as THREE from 'three';
import { PresentationPayload, PresentationViewType } from '../types';

export interface SpatialSlotPose {
  slotIndex: number;
  side: 'left' | 'right';
  basePos: THREE.Vector3;
  baseRotY: number;
}

const DEFAULT_PANEL_SLOTS: Array<{
  side: 'left' | 'right';
  pos: [number, number, number];
  rotY: number;
}> = [
  { side: 'left', pos: [-0.92, 1.32, -0.34], rotY: 0.36 },
  { side: 'right', pos: [0.92, 1.32, -0.34], rotY: -0.36 },
  { side: 'left', pos: [-1.18, 0.88, -0.14], rotY: 0.48 },
  { side: 'right', pos: [1.18, 0.88, -0.14], rotY: -0.48 },
];

/**
 * Computes coherent, non-overlapping 3D spatial positions around the central robot
 * for floating beveled information panels, 3D bar charts, 3D diagrams,
 * subject-specific 3D Explainer simulations, and 3D Knowledge Graphs.
 */
export class SpatialLayoutController {
  private panelDragOffsets = new Map<number, THREE.Vector3>();
  private chartBasePos = new THREE.Vector3(0.68, 0.56, 0.14);
  private diagramBasePos = new THREE.Vector3(-0.68, 0.58, 0.14);
  private explainerBasePos = new THREE.Vector3(0.7, 0.58, 0.18);
  private graphBasePos = new THREE.Vector3(0.68, 0.62, 0.22);

  getDefaultPanelPose(slotIndex: number, outPos: THREE.Vector3): {
    side: 'left' | 'right';
    rotY: number;
  } {
    const cfg = DEFAULT_PANEL_SLOTS[slotIndex] || DEFAULT_PANEL_SLOTS[0];
    outPos.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    const drag = this.panelDragOffsets.get(slotIndex);
    if (drag) {
      outPos.add(drag);
    }
    return { side: cfg.side, rotY: cfg.rotY };
  }

  applyPanelDrag(slotIndex: number, delta: THREE.Vector3): void {
    const cur = this.panelDragOffsets.get(slotIndex) || new THREE.Vector3();
    cur.add(delta);
    cur.x = THREE.MathUtils.clamp(cur.x, -0.55, 0.55);
    cur.y = THREE.MathUtils.clamp(cur.y, -0.35, 0.42);
    cur.z = THREE.MathUtils.clamp(cur.z, -0.35, 0.48);
    this.panelDragOffsets.set(slotIndex, cur);
  }

  resetOffsets(): void {
    this.panelDragOffsets.clear();
  }

  resolveStagePositions(params: {
    presentation: PresentationPayload | null;
    activeView: PresentationViewType;
    viewportWidth: number;
  }): {
    showChart3D: boolean;
    chartPos: THREE.Vector3;
    showDiagram3D: boolean;
    diagramPos: THREE.Vector3;
    showExplainer3D: boolean;
    explainerPos: THREE.Vector3;
    showGraph3D: boolean;
    graphPos: THREE.Vector3;
  } {
    const { presentation, activeView, viewportWidth } = params;
    const isNarrow = viewportWidth < 768;
    const spread = isNarrow ? 0.72 : 1.0;

    const hasChart = Boolean(presentation?.chart && presentation.chart.data.length > 0);
    const hasDiagram = Boolean(presentation?.diagram && presentation.diagram.length > 0);
    const hasGraph = Boolean(
      presentation?.knowledgeGraph && presentation.knowledgeGraph.entities.length >= 2
    );
    const hasBlueprintSim = Boolean(
      presentation?.spatialScene?.templateId === 'electric_vehicle' ||
        presentation?.spatialScene?.templateId === 'pendulum_mechanics' ||
        (presentation?.spatialScene?.simulationParameters?.length || 0) > 0
    );

    const isExplainer =
      Boolean(presentation) &&
      (presentation?.layoutType === 'explainer' || activeView === 'explainer');

    const showGraph3D = Boolean(
      hasGraph &&
        (activeView === 'knowledge_graph' ||
          presentation?.communicationMethod === 'knowledge_graph')
    );

    const showChart3D =
      hasChart &&
      !showGraph3D &&
      (activeView === 'statistics' ||
        activeView === 'overview' ||
        activeView === 'explainer' ||
        activeView === 'comparison');

    const showDiagram3D =
      hasDiagram &&
      !showGraph3D &&
      (activeView === 'diagram' ||
        activeView === 'explainer' ||
        activeView === 'overview');

    const showExplainer3D = Boolean(
      presentation &&
        !showGraph3D &&
        (isExplainer ||
          hasBlueprintSim ||
          (!hasChart && !hasDiagram && activeView === 'overview'))
    );

    if (showGraph3D) {
      this.graphBasePos.set(0.68 * spread, isNarrow ? 0.56 : 0.62, 0.22);
    }

    if (showChart3D && showExplainer3D) {
      this.explainerBasePos.set(-0.7 * spread, isNarrow ? 0.56 : 0.62, 0.18);
      this.chartBasePos.set(0.7 * spread, isNarrow ? 0.56 : 0.62, 0.16);
      this.diagramBasePos.set(-0.74 * spread, 1.18, -0.14);
    } else if (showChart3D) {
      this.chartBasePos.set(0.68 * spread, isNarrow ? 0.56 : 0.62, 0.2);
      this.diagramBasePos.set(-0.68 * spread, isNarrow ? 0.56 : 0.64, 0.18);
    } else if (showExplainer3D && showDiagram3D) {
      this.explainerBasePos.set(0.68 * spread, isNarrow ? 0.56 : 0.62, 0.2);
      this.diagramBasePos.set(-0.68 * spread, isNarrow ? 0.56 : 0.64, 0.18);
    } else {
      this.explainerBasePos.set(0.66 * spread, isNarrow ? 0.56 : 0.62, 0.22);
      this.diagramBasePos.set(0.66 * spread, isNarrow ? 0.56 : 0.62, 0.22);
    }

    return {
      showChart3D,
      chartPos: this.chartBasePos,
      showDiagram3D,
      diagramPos: this.diagramBasePos,
      showExplainer3D,
      explainerPos: this.explainerBasePos,
      showGraph3D,
      graphPos: this.graphBasePos,
    };
  }
}
