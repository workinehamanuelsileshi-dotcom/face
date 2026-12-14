import * as THREE from 'three';
import {
  DiagramNode,
  PresentationChart,
  SpatialAnchorTarget,
  SpatialKnowledgeGraphData,
  SpatialSelectionInfo,
  Theme,
} from '../types';

export const SPATIAL_PALETTE = {
  obsidian: '#070A12',
  graphite: '#141923',
  navyDeep: '#0A1628',
  navyMid: '#0F213B',
  silver: '#94A3B8',
  white: '#F8FAFC',
  electricBlue: '#2563EB',
  cyan: '#06B6D4',
  cyanBright: '#22D3EE',
  violet: '#7C3AED',
  teal: '#14B8A6',
  amber: '#F59E0B',
};

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

export interface SharedPbrPalette {
  titaniumMat: THREE.MeshStandardMaterial;
  graphiteMat: THREE.MeshStandardMaterial;
  glassDarkMat: THREE.MeshPhysicalMaterial;
  glassLightMat: THREE.MeshPhysicalMaterial;
  cyanAccentMat: THREE.MeshStandardMaterial;
  blueAccentMat: THREE.MeshStandardMaterial;
  violetAccentMat: THREE.MeshStandardMaterial;
  tealAccentMat: THREE.MeshStandardMaterial;
  amberAccentMat: THREE.MeshStandardMaterial;
  panelBodyGeo: THREE.ExtrudeGeometry;
  panelFrameGeo: THREE.ExtrudeGeometry;
  panelAccentBarGeo: THREE.BoxGeometry;
  panelFaceGeo: THREE.PlaneGeometry;
  panelColliderGeo: THREE.BoxGeometry;
  barPrismGeo: THREE.BoxGeometry;
  barCapGeo: THREE.BoxGeometry;
  nodeCoreGeo: THREE.OctahedronGeometry;
  nodeCollarGeo: THREE.TorusGeometry;
  pulseSphereGeo: THREE.SphereGeometry;
  dispose: () => void;
}

export function createSharedPbrPalette(): SharedPbrPalette {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const titaniumMat = trackM(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#94A3B8'),
      metalness: 0.86,
      roughness: 0.24,
      envMapIntensity: 1.05,
    })
  );

  const graphiteMat = trackM(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#131926'),
      metalness: 0.28,
      roughness: 0.58,
      envMapIntensity: 0.8,
    })
  );

  const glassDarkMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0A1628'),
      metalness: 0.08,
      roughness: 0.14,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.1,
    })
  );

  const glassLightMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0F213B'),
      metalness: 0.1,
      roughness: 0.16,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.0,
    })
  );

  const makeAccent = (hex: string, intensity = 0.26) =>
    trackM(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        emissive: new THREE.Color(hex),
        emissiveIntensity: intensity,
        metalness: 0.35,
        roughness: 0.28,
      })
    );

  const cyanAccentMat = makeAccent(SPATIAL_PALETTE.cyanBright, 0.36);
  const blueAccentMat = makeAccent(SPATIAL_PALETTE.electricBlue, 0.28);
  const violetAccentMat = makeAccent(SPATIAL_PALETTE.violet, 0.32);
  const tealAccentMat = makeAccent(SPATIAL_PALETTE.teal, 0.3);
  const amberAccentMat = makeAccent(SPATIAL_PALETTE.amber, 0.32);

  // Beveled 3D Spatial Panel Slab (actual volumetric thickness)
  const panelShape = createRoundedRectShape(0.49, 0.31, 0.022);
  const panelBodyGeo = trackG(
    new THREE.ExtrudeGeometry(panelShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    })
  );
  panelBodyGeo.translate(0, 0, -0.012);
  panelBodyGeo.computeVertexNormals();

  // Slightly wider metallic backing rim frame behind the panel
  const frameShape = createRoundedRectShape(0.515, 0.332, 0.026);
  const panelFrameGeo = trackG(
    new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    })
  );
  panelFrameGeo.translate(0, 0, -0.018);
  panelFrameGeo.computeVertexNormals();

  const panelAccentBarGeo = trackG(new THREE.BoxGeometry(0.16, 0.009, 0.008));
  const panelFaceGeo = trackG(new THREE.PlaneGeometry(0.46, 0.285));
  const panelColliderGeo = trackG(new THREE.BoxGeometry(0.52, 0.34, 0.06));

  // Unit height bar prism (bottom-anchored at y=0 via translate)
  const barPrismGeo = trackG(new THREE.BoxGeometry(1, 1, 1));
  barPrismGeo.translate(0, 0.5, 0);
  const barCapGeo = trackG(new THREE.BoxGeometry(1.04, 0.016, 1.04));

  const nodeCoreGeo = trackG(new THREE.OctahedronGeometry(0.055, 1));
  const nodeCollarGeo = trackG(new THREE.TorusGeometry(0.072, 0.006, 10, 28));
  nodeCollarGeo.rotateX(Math.PI / 2);
  const pulseSphereGeo = trackG(new THREE.SphereGeometry(0.013, 12, 10));

  return {
    titaniumMat,
    graphiteMat,
    glassDarkMat,
    glassLightMat,
    cyanAccentMat,
    blueAccentMat,
    violetAccentMat,
    tealAccentMat,
    amberAccentMat,
    panelBodyGeo,
    panelFrameGeo,
    panelAccentBarGeo,
    panelFaceGeo,
    panelColliderGeo,
    barPrismGeo,
    barCapGeo,
    nodeCoreGeo,
    nodeCollarGeo,
    pulseSphereGeo,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

export interface SpatialPanelAssembly {
  slotIndex: number;
  side: 'left' | 'right';
  group: THREE.Group;
  colliderMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshPhysicalMaterial;
  frameMesh: THREE.Mesh;
  frameMat: THREE.MeshStandardMaterial;
  accentBarMesh: THREE.Mesh;
  faceMesh: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  borderLine: THREE.LineLoop;
  borderMat: THREE.LineBasicMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  anchor: SpatialAnchorTarget | null;
  lastRenderKey: string;
  revealScale: number;
  focusPop: number;
  currentScaleMult: number;
  dragOffset: THREE.Vector3;
}

export function buildSpatialPanelAssembly(
  shared: SharedPbrPalette,
  slotIndex: number,
  side: 'left' | 'right',
  maxAnisotropy: number,
  borderGeo: THREE.BufferGeometry
): SpatialPanelAssembly {
  const group = new THREE.Group();
  group.name = `SpatialPanel3D_${slotIndex}`;
  group.visible = false;

  const frameMat = shared.titaniumMat.clone();
  const frameMesh = new THREE.Mesh(shared.panelFrameGeo, frameMat);
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;

  const bodyMat = shared.glassDarkMat.clone();
  const bodyMesh = new THREE.Mesh(shared.panelBodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  const accentBarMesh = new THREE.Mesh(shared.panelAccentBarGeo, shared.cyanAccentMat);
  accentBarMesh.position.set(-0.145, 0.16, 0.005);

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  const faceMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const faceMesh = new THREE.Mesh(shared.panelFaceGeo, faceMat);
  faceMesh.position.z = 0.0115;
  faceMesh.renderOrder = 4;

  // Soft depth drop-shadow halo behind physical panel slab
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x050811,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shared.panelFaceGeo, shadowMat);
  shadowMesh.position.set(0.016, -0.022, -0.026);
  shadowMesh.scale.set(1.06, 1.06, 1);
  shadowMesh.renderOrder = 1;

  const borderMat = new THREE.LineBasicMaterial({
    color: SPATIAL_PALETTE.cyan,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const borderLine = new THREE.LineLoop(borderGeo, borderMat);
  borderLine.position.z = 0.0125;
  borderLine.renderOrder = 5;

  // Lightweight invisible collider box so drag & click raycasting is crisp
  const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
  const colliderMesh = new THREE.Mesh(shared.panelColliderGeo, colliderMat);
  colliderMesh.userData.spatialSlotIndex = slotIndex;
  colliderMesh.userData.draggablePanel = true;

  group.add(
    shadowMesh,
    frameMesh,
    bodyMesh,
    accentBarMesh,
    faceMesh,
    borderLine,
    colliderMesh
  );

  return {
    slotIndex,
    side,
    group,
    colliderMesh,
    bodyMesh,
    bodyMat,
    frameMesh,
    frameMat,
    accentBarMesh,
    faceMesh,
    faceMat,
    shadowMesh,
    shadowMat,
    borderLine,
    borderMat,
    canvas,
    ctx,
    texture,
    anchor: null,
    lastRenderKey: '',
    revealScale: 0,
    focusPop: 0,
    currentScaleMult: 1,
    dragOffset: new THREE.Vector3(),
  };
}

export interface ChartBarEntry {
  id: string;
  label: string;
  value: number;
  formattedValue: string;
  unit?: string;
  note?: string;
  status: string;
  targetHeight: number;
  currentHeight: number;
  mesh: THREE.Mesh;
  capMesh: THREE.Mesh;
  colliderMesh: THREE.Mesh;
  barMat: THREE.MeshPhysicalMaterial;
  capMat: THREE.MeshStandardMaterial;
}

/**
 * Interactive 3D Bar Chart Plinth Assembly occupying real 3D scene space.
 * Bars rise smoothly from the graphite/titanium platform, respond to value updates,
 * and can be hovered, clicked, rotated, and pointed at by the robot.
 */
export class InteractiveChart3DAssembly {
  readonly group = new THREE.Group();
  readonly interactiveMeshes: THREE.Object3D[] = [];

  private shared: SharedPbrPalette;
  private plinthMesh!: THREE.Mesh;
  private rimMesh!: THREE.Mesh;
  private headerPlane!: THREE.Mesh;
  private headerCanvas: HTMLCanvasElement;
  private headerCtx: CanvasRenderingContext2D;
  private headerTex: THREE.CanvasTexture;
  private headerMat!: THREE.MeshBasicMaterial;

  private barsGroup = new THREE.Group();
  private bars: ChartBarEntry[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private lastChartSignature = '';
  private lastHeaderKey = '';
  private targetScale = 0;
  private reveal = 0;
  private userYaw = 0;

  constructor(shared: SharedPbrPalette, maxAnisotropy: number) {
    this.shared = shared;
    this.group.name = 'InteractiveChart3D';
    this.group.visible = false;

    const plinthGeo = new THREE.BoxGeometry(0.68, 0.036, 0.34);
    this.geometries.push(plinthGeo);
    this.plinthMesh = new THREE.Mesh(plinthGeo, shared.graphiteMat);
    this.plinthMesh.position.y = 0.018;
    this.plinthMesh.castShadow = true;
    this.plinthMesh.receiveShadow = true;

    const rimGeo = new THREE.BoxGeometry(0.7, 0.008, 0.36);
    this.geometries.push(rimGeo);
    this.rimMesh = new THREE.Mesh(rimGeo, shared.titaniumMat);
    this.rimMesh.position.y = 0.004;

    // Front readout plaque on plinth showing chart title & focused bar metric
    this.headerCanvas = document.createElement('canvas');
    this.headerCanvas.width = 512;
    this.headerCanvas.height = 128;
    this.headerCtx = this.headerCanvas.getContext('2d')!;
    this.headerTex = new THREE.CanvasTexture(this.headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;
    this.headerTex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

    const headerGeo = new THREE.PlaneGeometry(0.64, 0.15);
    this.geometries.push(headerGeo);
    this.headerMat = new THREE.MeshBasicMaterial({
      map: this.headerTex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.materials.push(this.headerMat);
    this.headerPlane = new THREE.Mesh(headerGeo, this.headerMat);
    this.headerPlane.position.set(0, 0.56, -0.09);
    this.headerPlane.renderOrder = 5;

    this.group.add(this.plinthMesh, this.rimMesh, this.barsGroup, this.headerPlane);
  }

  rotateBy(deltaYaw: number): void {
    this.userYaw += deltaYaw;
  }

  resetRotation(): void {
    this.userYaw = 0;
  }

  getBarWorldPosition(barId: string | null, out: THREE.Vector3): boolean {
    if (!this.group.visible) return false;
    const entry = barId ? this.bars.find((b) => b.id === barId) : this.bars[0];
    if (entry) {
      entry.capMesh.getWorldPosition(out);
      return true;
    }
    this.group.getWorldPosition(out);
    out.y += 0.25;
    return true;
  }

  private clearBars(): void {
    for (const bar of this.bars) {
      this.barsGroup.remove(bar.mesh, bar.capMesh, bar.colliderMesh);
      bar.barMat.dispose();
      bar.capMat.dispose();
      (bar.colliderMesh.material as THREE.Material).dispose();
    }
    this.bars = [];
    this.interactiveMeshes.length = 0;
    this.lastHeaderKey = '';
  }

  private drawHeaderTexture(
    chart: PresentationChart,
    selectedId: string | null,
    hoveredId: string | null
  ): void {
    const activeBar =
      this.bars.find((b) => b.id === (hoveredId || selectedId)) || this.bars[0];
    const headerKey = `${chart.id}|${chart.title}|${activeBar?.id || ''}|${activeBar?.formattedValue || ''}`;
    if (headerKey === this.lastHeaderKey) return;
    this.lastHeaderKey = headerKey;

    const { headerCtx: ctx, headerCanvas: c } = this;
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.fillStyle = 'rgba(10, 22, 40, 0.9)';
    ctx.beginPath();
    ctx.roundRect(4, 4, c.width - 8, c.height - 8, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = SPATIAL_PALETTE.cyanBright;
    ctx.font = '600 18px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillText('3D DATA SERIES', 22, 34);

    ctx.fillStyle = SPATIAL_PALETTE.white;
    ctx.font = '600 24px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillText(chart.title.slice(0, 34), 22, 70);

    if (activeBar) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 20px JetBrains Mono, monospace';
      ctx.fillText(
        `${activeBar.label.slice(0, 18)}: ${activeBar.formattedValue}`,
        22,
        104
      );
    }

    this.headerTex.needsUpdate = true;
  }

  update(params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    chart: PresentationChart | null | undefined;
    selectedId: string | null;
    compareTargetId: string | null;
    hoveredId: string | null;
    position: THREE.Vector3;
    reducedMotion: boolean;
    theme: Theme;
  }): void {
    const {
      dt,
      elapsed,
      visible,
      chart,
      selectedId,
      compareTargetId,
      hoveredId,
      position,
      reducedMotion,
    } = params;

    const shouldShow = Boolean(visible && chart && chart.data.length > 0);
    this.targetScale = shouldShow ? 1 : 0;
    this.reveal = THREE.MathUtils.damp(
      this.reveal,
      this.targetScale,
      reducedMotion ? 20 : 6.0,
      dt
    );

    if (this.reveal < 0.02 || !chart || chart.data.length === 0) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.group.position.copy(position);
    this.group.position.y += reducedMotion ? 0 : Math.sin(elapsed * 1.1) * 0.012;
    this.group.scale.setScalar(0.65 + 0.35 * this.reveal);
    this.group.rotation.y = THREE.MathUtils.damp(
      this.group.rotation.y,
      -0.36 + this.userYaw,
      8,
      dt
    );

    const pts = chart.data.slice(0, 7);
    const sig = `${chart.id}|${pts.map((p) => `${p.id}:${p.value}`).join(',')}`;
    if (sig !== this.lastChartSignature) {
      this.lastChartSignature = sig;
      this.clearBars();

      const maxVal = Math.max(...pts.map((p) => Math.abs(p.value)), 1);
      const count = pts.length;
      const spacing = Math.min(0.11, 0.56 / Math.max(1, count));
      const barWidth = Math.min(0.068, spacing * 0.66);
      const startX = -((count - 1) * spacing) / 2;

      pts.forEach((pt, i) => {
        const normH = Math.max(0.08, Math.abs(pt.value) / maxVal) * 0.38;
        const colorHex =
          i % 3 === 0
            ? SPATIAL_PALETTE.electricBlue
            : i % 3 === 1
            ? SPATIAL_PALETTE.cyan
            : SPATIAL_PALETTE.violet;

        const barMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(colorHex),
          emissive: new THREE.Color(colorHex),
          emissiveIntensity: 0.14,
          metalness: 0.35,
          roughness: 0.22,
          clearcoat: 0.75,
        });
        const capMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(SPATIAL_PALETTE.cyanBright),
          emissive: new THREE.Color(SPATIAL_PALETTE.cyanBright),
          emissiveIntensity: 0.45,
          metalness: 0.6,
          roughness: 0.2,
        });

        const mesh = new THREE.Mesh(this.shared.barPrismGeo, barMat);
        const bx = startX + i * spacing;
        mesh.position.set(bx, 0.036, 0.02);
        mesh.scale.set(barWidth, 0.01, barWidth);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const capMesh = new THREE.Mesh(this.shared.barCapGeo, capMat);
        capMesh.scale.set(barWidth, 1, barWidth);
        capMesh.position.set(bx, 0.044, 0.02);

        const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
        const colliderMesh = new THREE.Mesh(this.shared.barPrismGeo, colliderMat);
        colliderMesh.position.set(bx, 0.036, 0.02);
        colliderMesh.scale.set(barWidth * 1.35, normH + 0.06, barWidth * 1.6);

        const formattedValue =
          pt.formattedValue || `${pt.value}${pt.unit ? ` ${pt.unit}` : ''}`;

        const selectionPayload: SpatialSelectionInfo = {
          id: pt.id,
          kind: 'chart_bar',
          label: pt.label,
          subtitle: chart.title,
          detail: pt.note || `${pt.label}: ${formattedValue}`,
          metricValue: formattedValue,
          parentObjectId: chart.id,
        };
        colliderMesh.userData.spatialSelection = selectionPayload;
        colliderMesh.userData.rotatableObjectId = chart.id;

        this.barsGroup.add(mesh, capMesh, colliderMesh);
        this.interactiveMeshes.push(colliderMesh);

        this.bars.push({
          id: pt.id,
          label: pt.label,
          value: pt.value,
          formattedValue,
          unit: pt.unit,
          note: pt.note,
          status: pt.status,
          targetHeight: normH,
          currentHeight: 0.01,
          mesh,
          capMesh,
          colliderMesh,
          barMat,
          capMat,
        });
      });
    }

    // Animate bar heights & selection / comparison emphasis
    for (const bar of this.bars) {
      bar.currentHeight = THREE.MathUtils.damp(
        bar.currentHeight,
        bar.targetHeight,
        reducedMotion ? 20 : 7.5,
        dt
      );
      bar.mesh.scale.y = bar.currentHeight;
      bar.capMesh.position.y = 0.036 + bar.currentHeight + 0.008;

      const isSelected = selectedId === bar.id || compareTargetId === bar.id;
      const isHovered = hoveredId === bar.id;
      const targetEmissive = isSelected ? 0.52 : isHovered ? 0.36 : 0.14;
      bar.barMat.emissiveIntensity = THREE.MathUtils.damp(
        bar.barMat.emissiveIntensity,
        targetEmissive,
        10,
        dt
      );
      bar.capMat.emissiveIntensity = isSelected || isHovered ? 0.95 : 0.42;
      if (isSelected) {
        bar.capMat.color.set(
          compareTargetId === bar.id ? SPATIAL_PALETTE.violet : SPATIAL_PALETTE.cyanBright
        );
      } else {
        bar.capMat.color.set(SPATIAL_PALETTE.cyanBright);
      }
    }

    this.drawHeaderTexture(chart, selectedId, hoveredId);
  }

  getSelections(): SpatialSelectionInfo[] {
    return this.bars.map((b) => ({
      id: b.id,
      kind: 'chart_bar',
      label: b.label,
      detail: b.note || `${b.label}: ${b.formattedValue}`,
      metricValue: b.formattedValue,
    }));
  }

  dispose(): void {
    this.clearBars();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.headerTex.dispose();
  }
}

interface DiagramNode3DEntry {
  id: string;
  label: string;
  role: string;
  detail?: string;
  group: THREE.Group;
  coreMat: THREE.MeshPhysicalMaterial;
  collarMat: THREE.MeshStandardMaterial;
  colliderMesh: THREE.Mesh;
  basePos: THREE.Vector3;
}

interface DiagramEdge3D {
  fromIdx: number;
  toIdx: number;
  tubeMesh: THREE.Mesh;
  tubeMat: THREE.MeshStandardMaterial;
  curve: THREE.CatmullRomCurve3;
  pulseMesh: THREE.Mesh;
  phaseOffset: number;
}

/**
 * Interactive 3D Connected Diagram / Research Relationship Graph.
 * Displays connected polyhedral nodes and animated glowing conduits in 3D space.
 */
export class InteractiveDiagram3DAssembly {
  readonly group = new THREE.Group();
  readonly interactiveMeshes: THREE.Object3D[] = [];

  private shared: SharedPbrPalette;
  private nodes: DiagramNode3DEntry[] = [];
  private edges: DiagramEdge3D[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private lastSig = '';
  private reveal = 0;
  private userYaw = 0;
  private tmpPulsePos = new THREE.Vector3();

  constructor(shared: SharedPbrPalette) {
    this.shared = shared;
    this.group.name = 'InteractiveDiagram3D';
    this.group.visible = false;
  }

  rotateBy(deltaYaw: number): void {
    this.userYaw += deltaYaw;
  }

  resetRotation(): void {
    this.userYaw = 0;
  }

  getNodeWorldPosition(nodeId: string | null, out: THREE.Vector3): boolean {
    if (!this.group.visible) return false;
    const entry = nodeId
      ? this.nodes.find((n) => n.id === nodeId)
      : this.nodes[0];
    if (entry) {
      entry.group.getWorldPosition(out);
      return true;
    }
    this.group.getWorldPosition(out);
    return true;
  }

  private clear(): void {
    for (const n of this.nodes) {
      this.group.remove(n.group);
      n.coreMat.dispose();
      n.collarMat.dispose();
      (n.colliderMesh.material as THREE.Material).dispose();
    }
    for (const e of this.edges) {
      this.group.remove(e.tubeMesh, e.pulseMesh);
      e.tubeMesh.geometry.dispose();
      e.tubeMat.dispose();
    }
    for (const g of this.geometries) g.dispose();
    this.geometries = [];
    this.nodes = [];
    this.edges = [];
    this.interactiveMeshes.length = 0;
  }

  update(params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    nodes: DiagramNode[] | undefined;
    selectedId: string | null;
    compareTargetId: string | null;
    hoveredId: string | null;
    activeStepIndex: number;
    position: THREE.Vector3;
    reducedMotion: boolean;
  }): void {
    const {
      dt,
      elapsed,
      visible,
      nodes,
      selectedId,
      compareTargetId,
      hoveredId,
      activeStepIndex,
      position,
      reducedMotion,
    } = params;

    const list = nodes && nodes.length > 0 ? nodes.slice(0, 6) : [];
    const shouldShow = visible && list.length > 0;

    this.reveal = THREE.MathUtils.damp(
      this.reveal,
      shouldShow ? 1 : 0,
      reducedMotion ? 20 : 6.0,
      dt
    );

    if (this.reveal < 0.02 || list.length === 0) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.group.position.copy(position);
    this.group.scale.setScalar(0.68 + 0.32 * this.reveal);
    this.group.rotation.y = THREE.MathUtils.damp(
      this.group.rotation.y,
      0.28 + this.userYaw,
      8,
      dt
    );

    const sig = list.map((n) => `${n.id}:${n.label}:${(n.connectsTo || []).join(',')}`).join('|');
    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.clear();

      const count = list.length;
      const radius = 0.23;

      list.forEach((item, idx) => {
        const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
        const bx = Math.cos(angle) * radius;
        const by = 0.24 + ((idx % 2 === 0 ? 1 : -1) * 0.065) + Math.sin(angle) * 0.08;
        const bz = Math.sin(angle) * (radius * 0.55);

        const colorHex =
          idx % 3 === 0
            ? SPATIAL_PALETTE.electricBlue
            : idx % 3 === 1
            ? SPATIAL_PALETTE.cyan
            : SPATIAL_PALETTE.violet;

        const coreMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(colorHex),
          emissive: new THREE.Color(colorHex),
          emissiveIntensity: 0.24,
          metalness: 0.45,
          roughness: 0.2,
          clearcoat: 0.85,
        });
        const collarMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(SPATIAL_PALETTE.silver),
          emissive: new THREE.Color(SPATIAL_PALETTE.cyanBright),
          emissiveIntensity: 0.16,
          metalness: 0.85,
          roughness: 0.22,
        });

        const nodeGroup = new THREE.Group();
        nodeGroup.position.set(bx, by, bz);

        const core = new THREE.Mesh(this.shared.nodeCoreGeo, coreMat);
        core.castShadow = true;
        const collar = new THREE.Mesh(this.shared.nodeCollarGeo, collarMat);

        const colliderGeo = new THREE.SphereGeometry(0.095, 10, 8);
        this.geometries.push(colliderGeo);
        const colliderMesh = new THREE.Mesh(
          colliderGeo,
          new THREE.MeshBasicMaterial({ visible: false })
        );
        const selection: SpatialSelectionInfo = {
          id: item.id,
          kind: 'diagram_node',
          label: item.label,
          subtitle: item.role,
          detail: item.detail || `${item.label} (${item.role})`,
          parentObjectId: 'diagram_3d',
        };
        colliderMesh.userData.spatialSelection = selection;
        colliderMesh.userData.rotatableObjectId = 'diagram_3d';

        nodeGroup.add(core, collar, colliderMesh);
        this.group.add(nodeGroup);
        this.interactiveMeshes.push(colliderMesh);

        this.nodes.push({
          id: item.id,
          label: item.label,
          role: item.role,
          detail: item.detail,
          group: nodeGroup,
          coreMat,
          collarMat,
          colliderMesh,
          basePos: new THREE.Vector3(bx, by, bz),
        });
      });

      // Build explicit connections or sequential flow links
      const pairs: Array<[number, number]> = [];
      list.forEach((item, fromIdx) => {
        const targets = item.connectsTo || [];
        if (targets.length > 0) {
          targets.forEach((tid) => {
            const toIdx = list.findIndex((n) => n.id === tid);
            if (toIdx >= 0 && toIdx !== fromIdx) pairs.push([fromIdx, toIdx]);
          });
        } else if (fromIdx < list.length - 1) {
          pairs.push([fromIdx, fromIdx + 1]);
        }
      });

      pairs.slice(0, 8).forEach(([fromIdx, toIdx], eIdx) => {
        const a = this.nodes[fromIdx].basePos;
        const b = this.nodes[toIdx].basePos;
        const mid = new THREE.Vector3()
          .addVectors(a, b)
          .multiplyScalar(0.5);
        mid.y += 0.045;
        const curve = new THREE.CatmullRomCurve3([a.clone(), mid, b.clone()]);
        const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.0055, 6, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(SPATIAL_PALETTE.cyan),
          emissive: new THREE.Color(SPATIAL_PALETTE.cyanBright),
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.72,
          roughness: 0.3,
          metalness: 0.4,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        const pulseMesh = new THREE.Mesh(this.shared.pulseSphereGeo, this.shared.cyanAccentMat);

        this.group.add(tubeMesh, pulseMesh);
        this.edges.push({
          fromIdx,
          toIdx,
          tubeMesh,
          tubeMat,
          curve,
          pulseMesh,
          phaseOffset: eIdx * 0.23,
        });
      });
    }

    // Update node hover/selection/step animation and animated conduit pulses
    this.nodes.forEach((n, idx) => {
      const isSelected =
        selectedId === n.id ||
        compareTargetId === n.id ||
        (activeStepIndex >= 0 && idx === activeStepIndex % this.nodes.length);
      const isHovered = hoveredId === n.id;

      if (!reducedMotion) {
        n.group.position.y =
          n.basePos.y + Math.sin(elapsed * 1.7 + idx * 1.1) * 0.012;
        n.group.rotation.y += dt * (isSelected ? 0.9 : 0.28);
      }

      const scaleTarget = isHovered ? 1.24 : isSelected ? 1.16 : 1.0;
      const curScale = THREE.MathUtils.damp(n.group.scale.x, scaleTarget, 10, dt);
      n.group.scale.setScalar(curScale);

      n.coreMat.emissiveIntensity = isSelected || isHovered ? 0.65 : 0.22;
      n.collarMat.emissiveIntensity = isSelected || isHovered ? 0.75 : 0.14;
    });

    this.edges.forEach((e) => {
      const edgeActive =
        this.nodes[e.fromIdx]?.id === selectedId ||
        this.nodes[e.toIdx]?.id === selectedId;
      e.tubeMat.emissiveIntensity = edgeActive ? 0.68 : 0.25;
      if (reducedMotion) {
        e.pulseMesh.visible = false;
      } else {
        e.pulseMesh.visible = true;
        const t = (elapsed * 0.55 + e.phaseOffset) % 1;
        e.curve.getPointAt(t, this.tmpPulsePos);
        e.pulseMesh.position.copy(this.tmpPulsePos);
      }
    });
  }

  getSelections(): SpatialSelectionInfo[] {
    return this.nodes.map((n) => ({
      id: n.id,
      kind: 'diagram_node',
      label: n.label,
      subtitle: n.role,
      detail: n.detail || `${n.label} (${n.role})`,
    }));
  }

  dispose(): void {
    this.clear();
  }
}

interface GraphNode3DEntry {
  id: string;
  label: string;
  category: string;
  description: string;
  associatedObjectId?: string;
  group: THREE.Group;
  coreMat: THREE.MeshPhysicalMaterial;
  collarMat: THREE.MeshStandardMaterial;
  colliderMesh: THREE.Mesh;
  basePos: THREE.Vector3;
}

interface GraphEdge3DEntry {
  id: string;
  fromId: string;
  toId: string;
  tubeMesh: THREE.Mesh;
  tubeMat: THREE.MeshStandardMaterial;
  curve: THREE.CatmullRomCurve3;
  pulseMesh: THREE.Mesh;
  phaseOffset: number;
}

/**
 * Interactive 3D Knowledge Graph Assembly displaying grounded entities as physical
 * polyhedral nodes with metallic collars and glowing relational conduits inside WebGL space.
 */
export class InteractiveKnowledgeGraph3DAssembly {
  readonly group = new THREE.Group();
  readonly interactiveMeshes: THREE.Object3D[] = [];

  private shared: SharedPbrPalette;
  private nodes: GraphNode3DEntry[] = [];
  private edges: GraphEdge3DEntry[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private lastSig = '';
  private reveal = 0;
  private userYaw = 0;
  private userPitch = 0;
  private tmpPulsePos = new THREE.Vector3();

  constructor(shared: SharedPbrPalette) {
    this.shared = shared;
    this.group.name = 'InteractiveKnowledgeGraph3D';
    this.group.visible = false;
  }

  rotateBy(deltaYaw: number, deltaPitch = 0): void {
    this.userYaw += deltaYaw;
    this.userPitch = THREE.MathUtils.clamp(this.userPitch + deltaPitch, -0.35, 0.35);
  }

  resetRotation(): void {
    this.userYaw = 0;
    this.userPitch = 0;
  }

  getNodeWorldPosition(nodeId: string | null, out: THREE.Vector3): boolean {
    if (!this.group.visible) return false;
    const entry = nodeId
      ? this.nodes.find((n) => n.id === nodeId && n.group.visible)
      : this.nodes.find((n) => n.group.visible);
    if (entry) {
      entry.group.getWorldPosition(out);
      return true;
    }
    this.group.getWorldPosition(out);
    out.y += 0.28;
    return true;
  }

  private clear(): void {
    for (const n of this.nodes) {
      this.group.remove(n.group);
      n.coreMat.dispose();
      n.collarMat.dispose();
      (n.colliderMesh.material as THREE.Material).dispose();
    }
    for (const e of this.edges) {
      this.group.remove(e.tubeMesh, e.pulseMesh);
      e.tubeMesh.geometry.dispose();
      e.tubeMat.dispose();
    }
    for (const g of this.geometries) g.dispose();
    this.geometries = [];
    this.nodes = [];
    this.edges = [];
    this.interactiveMeshes.length = 0;
  }

  update(params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    graph: SpatialKnowledgeGraphData | null | undefined;
    selectedId: string | null;
    compareTargetId: string | null;
    hoveredId: string | null;
    hiddenObjectIds?: Set<string>;
    isolatedObjectId?: string | null;
    position: THREE.Vector3;
    reducedMotion: boolean;
  }): void {
    const {
      dt,
      elapsed,
      visible,
      graph,
      selectedId,
      compareTargetId,
      hoveredId,
      hiddenObjectIds,
      isolatedObjectId,
      position,
      reducedMotion,
    } = params;

    const entities = graph?.entities?.slice(0, 10) || [];
    const relations = graph?.relations || [];
    const shouldShow = Boolean(visible && entities.length >= 2 && !hiddenObjectIds?.has('knowledge_graph_3d'));

    this.reveal = THREE.MathUtils.damp(
      this.reveal,
      shouldShow ? 1 : 0,
      reducedMotion ? 20 : 6.0,
      dt
    );

    if (this.reveal < 0.02 || entities.length < 2) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.group.position.copy(position);
    this.group.scale.setScalar(0.66 + 0.34 * this.reveal);
    this.group.rotation.y = THREE.MathUtils.damp(this.group.rotation.y, this.userYaw, 8, dt);
    this.group.rotation.x = THREE.MathUtils.damp(this.group.rotation.x, this.userPitch, 8, dt);

    const sig = `${entities
      .map((e) => `${e.id}:${e.name}:${e.associatedObjectId || ''}`)
      .join('|')}__${relations.map((r) => `${r.fromId}->${r.toId}`).join(',')}`;

    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.clear();

      const paletteHex = [
        SPATIAL_PALETTE.electricBlue,
        SPATIAL_PALETTE.cyanBright,
        SPATIAL_PALETTE.violet,
        SPATIAL_PALETTE.teal,
        SPATIAL_PALETTE.amber,
      ];

      const count = entities.length;
      const radiusOuter = 0.28;

      entities.forEach((entity, idx) => {
        // Place entity 0 near raised center-back hub, others in balanced 3D constellation
        let bx = 0;
        let by = 0.32;
        let bz = 0;
        if (idx > 0) {
          const ringCount = count - 1;
          const a = ((idx - 1) / Math.max(1, ringCount)) * Math.PI * 2 - Math.PI / 2;
          const r = radiusOuter * (idx % 2 === 0 ? 0.88 : 1.08);
          bx = Math.cos(a) * r;
          by = 0.25 + ((idx % 3) - 1) * 0.075;
          bz = Math.sin(a) * (r * 0.58);
        }

        const colorHex = paletteHex[idx % paletteHex.length];
        const coreMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(colorHex),
          emissive: new THREE.Color(colorHex),
          emissiveIntensity: 0.28,
          metalness: 0.4,
          roughness: 0.2,
          clearcoat: 0.85,
        });
        const collarMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(SPATIAL_PALETTE.silver),
          emissive: new THREE.Color(colorHex),
          emissiveIntensity: 0.18,
          metalness: 0.84,
          roughness: 0.22,
        });

        const nodeGroup = new THREE.Group();
        nodeGroup.position.set(bx, by, bz);

        const core = new THREE.Mesh(this.shared.nodeCoreGeo, coreMat);
        core.scale.setScalar(idx === 0 ? 1.18 : 0.92);
        core.castShadow = true;

        const collar = new THREE.Mesh(this.shared.nodeCollarGeo, collarMat);
        collar.scale.setScalar(idx === 0 ? 1.15 : 0.92);

        const colliderGeo = new THREE.SphereGeometry(0.09, 10, 8);
        this.geometries.push(colliderGeo);
        const colliderMesh = new THREE.Mesh(
          colliderGeo,
          new THREE.MeshBasicMaterial({ visible: false })
        );
        const selection: SpatialSelectionInfo = {
          id: entity.id,
          kind: 'graph_node',
          label: entity.name,
          subtitle: entity.category,
          detail: entity.description,
          parentObjectId: 'knowledge_graph_3d',
          ...(entity.associatedObjectId
            ? { associatedComponentId: entity.associatedObjectId }
            : {}),
        };
        colliderMesh.userData.spatialSelection = selection;
        colliderMesh.userData.rotatableObjectId = 'knowledge_graph_3d';

        nodeGroup.add(core, collar, colliderMesh);
        this.group.add(nodeGroup);
        this.interactiveMeshes.push(colliderMesh);

        this.nodes.push({
          id: entity.id,
          label: entity.name,
          category: entity.category,
          description: entity.description,
          associatedObjectId: entity.associatedObjectId,
          group: nodeGroup,
          coreMat,
          collarMat,
          colliderMesh,
          basePos: new THREE.Vector3(bx, by, bz),
        });
      });

      const nodeMap = new Map(this.nodes.map((n) => [n.id, n]));
      relations.slice(0, 14).forEach((rel, idx) => {
        const fromNode = nodeMap.get(rel.fromId);
        const toNode = nodeMap.get(rel.toId);
        if (!fromNode || !toNode) return;

        const mid = new THREE.Vector3()
          .addVectors(fromNode.basePos, toNode.basePos)
          .multiplyScalar(0.5);
        mid.y += 0.05;
        const curve = new THREE.CatmullRomCurve3([
          fromNode.basePos.clone(),
          mid,
          toNode.basePos.clone(),
        ]);
        const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.005, 6, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(SPATIAL_PALETTE.cyan),
          emissive: new THREE.Color(SPATIAL_PALETTE.cyanBright),
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.72,
          roughness: 0.3,
          metalness: 0.4,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        const pulseMesh = new THREE.Mesh(
          this.shared.pulseSphereGeo,
          this.shared.cyanAccentMat
        );

        this.group.add(tubeMesh, pulseMesh);
        this.edges.push({
          id: rel.id,
          fromId: rel.fromId,
          toId: rel.toId,
          tubeMesh,
          tubeMat,
          curve,
          pulseMesh,
          phaseOffset: idx * 0.19,
        });
      });
    }

    const isolatedValid = Boolean(
      isolatedObjectId && this.nodes.some((n) => n.id === isolatedObjectId)
    );
    const connectedToIsolated = new Set<string>();
    if (isolatedValid && isolatedObjectId) {
      connectedToIsolated.add(isolatedObjectId);
      for (const e of this.edges) {
        if (e.fromId === isolatedObjectId) connectedToIsolated.add(e.toId);
        if (e.toId === isolatedObjectId) connectedToIsolated.add(e.fromId);
      }
    }

    this.nodes.forEach((n, idx) => {
      const hidden =
        Boolean(hiddenObjectIds?.has(n.id)) ||
        (isolatedValid && !connectedToIsolated.has(n.id));
      n.group.visible = !hidden;
      if (hidden) return;

      const isSelected = selectedId === n.id || compareTargetId === n.id;
      const isHovered = hoveredId === n.id;

      if (!reducedMotion) {
        n.group.position.y =
          n.basePos.y + Math.sin(elapsed * 1.45 + idx * 0.9) * 0.011;
        n.group.rotation.y += dt * (isSelected ? 0.85 : 0.25);
      }

      const scaleTarget = isHovered ? 1.24 : isSelected ? 1.18 : 1.0;
      const curScale = THREE.MathUtils.damp(n.group.scale.x, scaleTarget, 10, dt);
      n.group.scale.setScalar(curScale);

      n.coreMat.emissiveIntensity =
        compareTargetId === n.id ? 0.72 : isSelected || isHovered ? 0.65 : 0.26;
      n.collarMat.emissiveIntensity = isSelected || isHovered ? 0.75 : 0.16;
    });

    this.edges.forEach((e) => {
      const fromVisible = this.nodes.find((n) => n.id === e.fromId)?.group.visible;
      const toVisible = this.nodes.find((n) => n.id === e.toId)?.group.visible;
      const showEdge = Boolean(fromVisible && toVisible);
      e.tubeMesh.visible = showEdge;
      if (!showEdge) {
        e.pulseMesh.visible = false;
        return;
      }

      const pairMatch =
        (selectedId === e.fromId && compareTargetId === e.toId) ||
        (selectedId === e.toId && compareTargetId === e.fromId);
      const endpointMatch =
        selectedId === e.fromId ||
        selectedId === e.toId ||
        hoveredId === e.fromId ||
        hoveredId === e.toId;

      e.tubeMat.emissiveIntensity = pairMatch ? 0.95 : endpointMatch ? 0.65 : 0.22;
      e.tubeMat.opacity = pairMatch || endpointMatch ? 0.95 : 0.45;
      e.tubeMat.color.set(pairMatch ? SPATIAL_PALETTE.violet : SPATIAL_PALETTE.cyan);

      if (reducedMotion) {
        e.pulseMesh.visible = false;
      } else {
        e.pulseMesh.visible = true;
        const speed = pairMatch ? 0.85 : 0.48;
        const t = (elapsed * speed + e.phaseOffset) % 1;
        e.curve.getPointAt(t, this.tmpPulsePos);
        e.pulseMesh.position.copy(this.tmpPulsePos);
      }
    });
  }

  getSelections(): SpatialSelectionInfo[] {
    return this.nodes
      .filter((n) => n.group.visible)
      .map((n) => ({
        id: n.id,
        kind: 'graph_node',
        label: n.label,
        subtitle: n.category,
        detail: n.description,
        parentObjectId: 'knowledge_graph_3d',
        ...(n.associatedObjectId ? { associatedComponentId: n.associatedObjectId } : {}),
      }));
  }

  dispose(): void {
    this.clear();
  }
}
