import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CharacterProfileId,
  CommunicationState,
  ExplainerSubjectDomain,
  ExpressionAnimationPreferences,
  ExpressionBlend,
  InteractionPreferences,
  PresentationLayoutType,
  PresentationMode,
  PresentationPayload,
  PresentationSource,
  PresentationViewType,
  RenderQualityMode,
  ResearchPhase,
  SpatialAnchorKind,
  SpatialSceneCommand,
  SpatialSelectionInfo,
  Theme,
} from '../types';
import { CharacterAdapter, loadCharacterAdapter } from '../3d/CharacterRigAdapter';
import { DEFAULT_CHARACTER_PROFILE_ID } from '../profiles/CharacterProfile';
import {
  DEFAULT_EXPRESSION_ANIMATION,
  DEFAULT_INTERACTION_PREFS,
} from '../utils/storage';
import { PresentationAwarenessController } from './PresentationAwarenessController';
import { SpeechGestureSynchronizer } from './SpeechGestureSynchronizer';
import { AdaptiveRenderingController } from './AdaptiveRenderingController';
import { PresentationFocusController } from './PresentationFocusController';
import { SpatialInterfaceController } from './SpatialInterfaceController';
import { CameraOrchestrationController } from './CameraOrchestrationController';
import { ObjectSelectionManager } from './ObjectSelectionManager';
import { ThreeDObjectInteractionController } from './ThreeDObjectInteractionController';

export interface SpatialSceneLiveState {
  mode: PresentationMode;
  theme: Theme;
  characterId?: CharacterProfileId;
  expressionAnimation?: ExpressionAnimationPreferences;
  interaction?: InteractionPreferences;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  researchPhase: ResearchPhase;
  speechAmplitude: number;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  presenterGazeBias: { x: number; y: number };
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  layoutType: PresentationLayoutType | null;
  activeView: PresentationViewType;
  selectedCardId: string | null;
  hasSelectedChartPoint: boolean;
  activeProcessStepIndex: number;
  activeSentenceIndex?: number;
  spokenText: string;
  lastUserMessage?: string;
  isPausedForReading?: boolean;
  reducedMotion: boolean;
  renderQuality: RenderQualityMode;
  selected3DObject: SpatialSelectionInfo | null;
  sceneCommand: SpatialSceneCommand | null;
  activePresentation: PresentationPayload | null;
  discoveredSources: PresentationSource[];
  connectionPairs: Array<[string, string]>;
  simulationValues?: Record<string, number>;
}

export interface Projected3DCallout {
  info: SpatialSelectionInfo;
  x: number;
  y: number;
  visible: boolean;
}

export interface SpatialSceneCallbacks {
  onRobotTap: () => void;
  onRobotInterrupt: () => void;
  onSelectSpatialTarget: (id: string, kind: SpatialAnchorKind) => void;
  onSelect3DObject: (info: SpatialSelectionInfo | null) => void;
  onHover3DObject: (info: SpatialSelectionInfo | null) => void;
  onDomainResolved?: (domain: ExplainerSubjectDomain) => void;
  onProjectedCallout?: (callout: Projected3DCallout | null) => void;
  onContextLost: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererStr
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoftware;
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(10, 12, 18, 0.36)');
    grad.addColorStop(0.45, 'rgba(10, 12, 18, 0.14)');
    grad.addColorStop(1, 'rgba(10, 12, 18, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArchitecturalStageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    const cx = 256;
    const cy = 256;

    // Subtle concentric spatial grid ticks (high-precision architectural lab floor)
    const rings = [76, 132, 190, 242];
    rings.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx % 2 === 0 ? 'rgba(37, 99, 235, 0.22)' : 'rgba(6, 182, 212, 0.16)';
      ctx.lineWidth = idx === 1 ? 1.8 : 1.1;
      ctx.stroke();
    });

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let a = 0; a < 12; a++) {
      const theta = (a / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(theta) * 58, cy + Math.sin(theta) * 58);
      ctx.lineTo(cx + Math.cos(theta) * 246, cy + Math.sin(theta) * 246);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

/**
 * Unified Three.js Spatial Scene Manager hosting the 3D robot, draggable 3D information panels,
 * 3D extruded charts, 3D connected diagrams, subject-specific 3D Explainer models,
 * PBR studio lighting, adaptive rendering, and direct pointer/touch/voice manipulation.
 */
export class SpatialSceneManager {
  private container: HTMLElement;
  private getLiveState: () => SpatialSceneLiveState;
  private getCallbacks: () => SpatialSceneCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator!: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private characterHostGroup = new THREE.Group();
  private activeAdapter: CharacterAdapter | null = null;
  private requestedCharacterId: CharacterProfileId | null = null;
  private loadRequestSeq = 0;
  private emptyHandProbe = new THREE.Vector3(0, 0.9, 0.2);

  private floorMaterial!: THREE.ShadowMaterial;
  private stageGridMat!: THREE.MeshBasicMaterial;
  private stageGridPlane!: THREE.Mesh;
  private stageGridTex!: THREE.CanvasTexture;
  private contactShadowPlane!: THREE.Mesh;
  private contactShadowTex!: THREE.CanvasTexture;

  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private holoFillLight!: THREE.PointLight;

  private cameraCtrl = new CameraOrchestrationController();
  private selectionMgr = new ObjectSelectionManager();
  private awarenessCtrl = new PresentationAwarenessController();
  private speechSync = new SpeechGestureSynchronizer();
  private objectInteraction = new ThreeDObjectInteractionController();
  private spatialUi!: SpatialInterfaceController;
  private renderCtrl = new AdaptiveRenderingController();

  private pointerNorm = { x: 0, y: 0 };
  private pointerActive = false;
  private lastPointerMoveAt = -999;

  private targetWorldProbe = new THREE.Vector3(0.88, 1.24, -0.34);
  private secondaryTargetWorldProbe = new THREE.Vector3(-0.88, 1.24, -0.34);
  private projectProbe = new THREE.Vector3();
  private neutralRimColorLight = new THREE.Color('#AEBFD4');
  private labRimColor = new THREE.Color('#38BDF8');
  private tmpColor = new THREE.Color();

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;
  private isSoftwareGl = false;
  private activeTheme: Theme | null = null;
  private lastCommandNonce = -1;
  private lastPresentationId = '';
  private lastDomain: ExplainerSubjectDomain = 'general';
  private lastHoveredId: string | null = null;
  private lastCalloutEmitAt = 0;
  private activeFocusPresetOverride: 'focus_object' | 'detailed_inspection' | null = null;

  private simParams: Record<string, number> = {};
  private explodedModel = false;
  private isolatedObjectId: string | null = null;
  private hiddenObjectIds = new Set<string>();
  private selectionGlanceNonce = 0;
  private lastSelectedGlanceId: string | null = null;

  constructor(
    container: HTMLElement,
    getLiveState: () => SpatialSceneLiveState,
    getCallbacks: () => SpatialSceneCallbacks
  ) {
    this.container = container;
    this.getLiveState = getLiveState;
    this.getCallbacks = getCallbacks;
    this.init();
  }

  private init(): void {
    this.isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#F7F7F7', 0.04);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();

    this.camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 30);

    // Three-point studio lighting + cool sky/ground fill + spatial lab bounce light
    this.hemiLight = new THREE.HemisphereLight('#FFFFFF', '#97A4B8', 0.58);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFFDF8', 1.18);
    this.keyLight.position.set(2.4, 4.2, 3.4);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 12;
      const d = 2.2;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.015;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#AEBFD4', 0.68);
    this.rimLight.position.set(-2.9, 2.3, -2.2);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight('#F9F5EE', 0.28);
    this.fillLight.position.set(-2.0, 0.8, 2.6);
    this.scene.add(this.fillLight);

    this.holoFillLight = new THREE.PointLight('#22D3EE', 0, 5.2, 2);
    this.holoFillLight.position.set(0, 1.38, -0.42);
    this.scene.add(this.holoFillLight);

    // Grounded architectural floor + radial stage grid + contact shadow (offset >= 0.002 on Y)
    const floorGeo = new THREE.CircleGeometry(3.8, 48);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMaterial = new THREE.ShadowMaterial({ opacity: 0.16 });
    const shadowFloor = new THREE.Mesh(floorGeo, this.floorMaterial);
    shadowFloor.position.y = 0;
    shadowFloor.receiveShadow = true;
    this.scene.add(shadowFloor);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.stageGridTex = createArchitecturalStageTexture(maxAniso);
    const gridGeo = new THREE.PlaneGeometry(3.4, 3.4);
    gridGeo.rotateX(-Math.PI / 2);
    this.stageGridMat = new THREE.MeshBasicMaterial({
      map: this.stageGridTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.stageGridPlane = new THREE.Mesh(gridGeo, this.stageGridMat);
    this.stageGridPlane.position.y = 0.003;
    this.scene.add(this.stageGridPlane);

    this.contactShadowTex = createContactShadowTexture();
    const contactGeo = new THREE.PlaneGeometry(1.15, 0.88);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    });
    this.contactShadowPlane = new THREE.Mesh(contactGeo, contactMat);
    this.contactShadowPlane.position.y = 0.002;
    this.scene.add(this.contactShadowPlane);

    // Character host mounts only the active 3D character rig & disposes inactive ones
    this.scene.add(this.characterHostGroup);

    this.spatialUi = new SpatialInterfaceController(maxAniso);
    this.scene.add(this.spatialUi.group);

    const initial = this.getLiveState();
    this.applyTheme(initial.theme);
    this.ensureCharacterLoaded(initial.characterId || DEFAULT_CHARACTER_PROFILE_ID);
    this.cameraCtrl.snap(this.camera, {
      mode: initial.mode,
      researchPhase: initial.researchPhase,
      faceState: initial.faceState,
      cameraPreset: initial.mode === 'intelligence' ? 'wide_presenter' : 'closeup',
      hasFocusedObject: false,
      aspect: width / height,
      viewportWidth: window.innerWidth,
      pointerNorm: this.pointerNorm,
      reducedMotion: initial.reducedMotion,
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerLeave);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('dblclick', this.handleDoubleClick);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private ensureCharacterLoaded(characterId: CharacterProfileId): void {
    if (this.requestedCharacterId === characterId) return;
    this.requestedCharacterId = characterId;
    const seq = ++this.loadRequestSeq;

    void loadCharacterAdapter(characterId, this.activeTheme || this.getLiveState().theme)
      .then((nextAdapter) => {
        if (this.disposed || seq !== this.loadRequestSeq) {
          nextAdapter.dispose();
          return;
        }
        const prev = this.activeAdapter;
        this.characterHostGroup.clear();
        prev?.dispose();

        this.activeAdapter = nextAdapter;
        nextAdapter.setTheme(this.activeTheme || this.getLiveState().theme);
        this.characterHostGroup.add(nextAdapter.root);
      })
      .catch((err) => {
        console.warn('[SpatialSceneManager] Failed loading character:', characterId, err);
      });
  }

  private applyTheme(theme: Theme): void {
    if (this.activeTheme === theme) return;
    this.activeTheme = theme;
    this.activeAdapter?.setTheme(theme);

    if (theme === 'dark') {
      this.scene.fog = new THREE.FogExp2('#0D0D0F', 0.048);
      this.renderer.toneMappingExposure = 1.02;
      this.hemiLight.intensity = 0.54;
      this.hemiLight.groundColor.set('#1F242D');
      this.keyLight.intensity = 1.24;
      this.rimLight.intensity = 1.05;
      this.floorMaterial.opacity = 0.34;
      (this.contactShadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.94;
    } else {
      this.scene.fog = new THREE.FogExp2('#F7F7F7', 0.036);
      this.renderer.toneMappingExposure = 0.96;
      this.hemiLight.intensity = 0.58;
      this.hemiLight.groundColor.set('#97A4B8');
      this.keyLight.intensity = 1.18;
      this.rimLight.intensity = 0.68;
      this.floorMaterial.opacity = 0.14;
      (this.contactShadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.72;
    }
  }

  private findSelectableObject(targetId: string): SpatialSelectionInfo | undefined {
    const list = this.spatialUi.getSelectableObjectsList();
    return (
      list.find((s) => s.id === targetId) ||
      list.find((s) => s.associatedComponentId === targetId)
    );
  }

  private triggerSelectionGlance(id: string | null): void {
    if (id && id !== this.lastSelectedGlanceId) {
      this.lastSelectedGlanceId = id;
      this.selectionGlanceNonce += 1;
    } else if (!id) {
      this.lastSelectedGlanceId = null;
    }
  }

  private processIncomingCommand(cmd: SpatialSceneCommand | null): void {
    if (!cmd || cmd.nonce === this.lastCommandNonce) return;
    this.lastCommandNonce = cmd.nonce;

    if (cmd.type === 'zoom_in') {
      this.cameraCtrl.adjustZoom(0.5);
      if (cmd.targetId) {
        this.activeFocusPresetOverride = 'detailed_inspection';
        const match = this.findSelectableObject(cmd.targetId);
        if (match) {
          this.selectionMgr.select(match);
          this.triggerSelectionGlance(match.id);
          this.getCallbacks().onSelect3DObject(match);
        }
      }
    } else if (cmd.type === 'zoom_out') {
      this.cameraCtrl.adjustZoom(-0.5);
      this.activeFocusPresetOverride = null;
    } else if (cmd.type === 'rotate_model') {
      this.spatialUi.rotateModel(
        cmd.targetId || 'explainer_model',
        cmd.deltaYaw ?? Math.PI * 0.4,
        cmd.deltaPitch ?? 0
      );
    } else if (cmd.type === 'expand_object') {
      this.explodedModel = true;
      this.activeFocusPresetOverride = 'focus_object';
    } else if (cmd.type === 'collapse_object') {
      this.explodedModel = false;
    } else if (cmd.type === 'isolate_object') {
      const target = cmd.targetId || this.selectionMgr.getSelected()?.id || null;
      if (target) {
        const match = this.findSelectableObject(target);
        const resolvedId = match?.id || target;
        this.isolatedObjectId = resolvedId;
        this.hiddenObjectIds.delete(resolvedId);
        this.activeFocusPresetOverride = 'detailed_inspection';
        if (match) {
          this.selectionMgr.select(match);
          this.triggerSelectionGlance(match.id);
          this.getCallbacks().onSelect3DObject(match);
        }
      }
    } else if (cmd.type === 'hide_object') {
      const target = cmd.targetId || this.selectionMgr.getSelected()?.id || null;
      if (target) {
        const match = this.findSelectableObject(target);
        const resolvedId = match?.id || target;
        this.hiddenObjectIds.add(resolvedId);
        if (this.selectionMgr.getSelected()?.id === resolvedId) {
          this.selectionMgr.select(null);
          this.triggerSelectionGlance(null);
          this.getCallbacks().onSelect3DObject(null);
        }
      }
    } else if (cmd.type === 'show_whole_system') {
      this.hiddenObjectIds.clear();
      this.isolatedObjectId = null;
      this.explodedModel = false;
      this.activeFocusPresetOverride = null;
      this.cameraCtrl.resetUserOffsets();
      this.spatialUi.resetLayoutAndRotations();
      this.selectionMgr.setComparePair(this.selectionMgr.getSelected(), null);
    } else if (cmd.type === 'set_simulation_param') {
      if (cmd.simulationParamId && typeof cmd.simulationParamValue === 'number' && Number.isFinite(cmd.simulationParamValue)) {
        this.simParams[cmd.simulationParamId] = cmd.simulationParamValue;
      }
    } else if (cmd.type === 'focus_object') {
      this.activeFocusPresetOverride = 'focus_object';
      if (cmd.targetId) {
        const match = this.findSelectableObject(cmd.targetId);
        const resolvedId = match?.id || cmd.targetId;
        this.hiddenObjectIds.delete(resolvedId);
        if (match) {
          this.selectionMgr.select(match);
          this.triggerSelectionGlance(match.id);
          this.getCallbacks().onSelect3DObject(match);
        }
      }
    } else if (cmd.type === 'compare_objects' || cmd.type === 'focus_relationship') {
      const list = this.spatialUi.getSelectableObjectsList();
      const first =
        (cmd.targetId && this.findSelectableObject(cmd.targetId)) ||
        list[0] ||
        null;
      const second =
        (cmd.secondaryTargetId && this.findSelectableObject(cmd.secondaryTargetId)) ||
        list.find((s) => s.id !== first?.id) ||
        null;
      this.selectionMgr.setComparePair(first, second);
      this.activeFocusPresetOverride = null;
      if (first) {
        this.triggerSelectionGlance(first.id);
        this.getCallbacks().onSelect3DObject({
          ...first,
          compareTargetId: second?.id || null,
        });
      }
    } else if (cmd.type === 'restore_scene_state' && cmd.sceneState) {
      const saved = cmd.sceneState;
      this.explodedModel = Boolean(saved.exploded);
      this.isolatedObjectId = saved.isolatedObjectId || null;
      this.hiddenObjectIds = new Set(saved.hiddenObjectIds || []);
      this.activeFocusPresetOverride =
        saved.cameraPreset === 'focus_object' ||
        saved.cameraPreset === 'detailed_inspection'
          ? saved.cameraPreset
          : null;
      this.cameraCtrl.resetUserOffsets();
      this.selectionMgr.setComparePair(null, null);
      if (saved.selected3DObjectId) {
        const match = this.findSelectableObject(saved.selected3DObjectId);
        if (match) {
          this.selectionMgr.select(match);
          this.triggerSelectionGlance(match.id);
          this.getCallbacks().onSelect3DObject(match);
        }
      }
    } else if (cmd.type === 'reset_view') {
      this.hiddenObjectIds.clear();
      this.isolatedObjectId = null;
      this.explodedModel = false;
      this.cameraCtrl.resetUserOffsets();
      this.spatialUi.resetLayoutAndRotations();
      this.selectionMgr.setComparePair(this.selectionMgr.getSelected(), null);
      this.activeFocusPresetOverride = null;
    }
  }

  private buildInteractionHooks() {
    const state = this.getLiveState();
    const cbs = this.getCallbacks();
    return {
      isSpeaking: state.isSpeaking,
      onRobotTap: cbs.onRobotTap,
      onRobotInterrupt: cbs.onRobotInterrupt,
      onHoverChange: (hovered: SpatialSelectionInfo | null) => {
        this.selectionMgr.setHovered(hovered);
        const nextId = hovered?.id || null;
        if (nextId !== this.lastHoveredId) {
          this.lastHoveredId = nextId;
          cbs.onHover3DObject(hovered);
        }
      },
      onSelectObject: (selected: SpatialSelectionInfo | null) => {
        this.selectionMgr.select(selected);
        this.triggerSelectionGlance(selected?.id || null);
        if (selected) {
          this.activeFocusPresetOverride =
            selected.kind === 'explainer_part' || selected.kind === 'graph_node'
              ? 'detailed_inspection'
              : 'focus_object';
          cbs.onSelect3DObject(selected);
          if (selected.kind === 'panel' || selected.kind === 'news_panel') {
            cbs.onSelectSpatialTarget(
              selected.id,
              selected.kind === 'news_panel' ? 'news' : 'card'
            );
          } else if (selected.kind === 'chart_bar') {
            cbs.onSelectSpatialTarget(selected.id, 'chart');
          } else if (selected.kind === 'diagram_node' || selected.kind === 'graph_node') {
            cbs.onSelectSpatialTarget(selected.id, 'diagram');
          }
        }
      },
      onRotateModel: (modelId: string, deltaYaw: number, deltaPitch: number) => {
        this.spatialUi.rotateModel(modelId, deltaYaw, deltaPitch);
      },
    };
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.objectInteraction.handlePointerDown(
      e,
      this.renderer.domElement,
      this.camera,
      this.spatialUi.getInteractiveTargets()
    );
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNorm.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNorm.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.pointerActive = true;
    this.lastPointerMoveAt = this.elapsed;

    const cursor = this.objectInteraction.handlePointerMove(
      e,
      this.renderer.domElement,
      this.camera,
      this.activeAdapter?.root || null,
      this.spatialUi.getInteractiveTargets(),
      this.cameraCtrl,
      this.spatialUi.layoutCtrl,
      this.buildInteractionHooks()
    );
    this.renderer.domElement.style.cursor = cursor;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.objectInteraction.handlePointerUp(
      e,
      this.renderer.domElement,
      this.camera,
      this.activeAdapter?.root || null,
      this.spatialUi.getInteractiveTargets(),
      this.buildInteractionHooks()
    );
  };

  private handlePointerLeave = (): void => {
    this.pointerActive = false;
    this.pointerNorm.x = 0;
    this.pointerNorm.y = 0;
    this.selectionMgr.setHovered(null);
    if (this.lastHoveredId !== null) {
      this.lastHoveredId = null;
      this.getCallbacks().onHover3DObject(null);
    }
    this.objectInteraction.resetPointerState();
    this.renderer.domElement.style.cursor = 'default';
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.objectInteraction.handleWheel(e, this.cameraCtrl);
  };

  private handleDoubleClick = (): void => {
    this.cameraCtrl.resetUserOffsets();
    this.activeFocusPresetOverride = null;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.getCallbacks().onContextLost();
  };

  private tick = (now: number): void => {
    if (this.disposed) return;

    const dt = this.renderCtrl.sampleDelta(now, this.lastTime);
    this.lastTime = now;

    if (!this.renderCtrl.shouldRender()) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    this.elapsed += dt;
    const state = this.getLiveState();
    const cbs = this.getCallbacks();

    this.renderCtrl.applyQualitySettings(
      this.renderer,
      this.keyLight,
      this.isSoftwareGl,
      state.renderQuality
    );
    this.applyTheme(state.theme);
    this.ensureCharacterLoaded(state.characterId || DEFAULT_CHARACTER_PROFILE_ID);

    const exprAnimPrefs = state.expressionAnimation || DEFAULT_EXPRESSION_ANIMATION;
    const interactionPrefs = state.interaction || DEFAULT_INTERACTION_PREFS;

    const presId = state.activePresentation?.id || '';
    if (presId !== this.lastPresentationId) {
      this.lastPresentationId = presId;
      this.hiddenObjectIds.clear();
      this.isolatedObjectId = null;
      this.explodedModel = false;
      this.activeFocusPresetOverride = null;
      this.simParams = {};
      state.activePresentation?.spatialScene?.simulationParameters?.forEach((p) => {
        this.simParams[p.id] = p.value;
      });
    }
    if (state.simulationValues) {
      for (const [k, v] of Object.entries(state.simulationValues)) {
        if (Number.isFinite(v)) this.simParams[k] = v;
      }
    }

    this.processIncomingCommand(state.sceneCommand);

    // Sync selection state from React (e.g. if user clicked an Inspector item or keyboard cycled)
    if (
      state.selected3DObject &&
      this.selectionMgr.getSelected()?.id !== state.selected3DObject.id
    ) {
      this.selectionMgr.select(state.selected3DObject);
    } else if (!state.selected3DObject && !state.selectedCardId) {
      this.selectionMgr.select(null);
      this.activeFocusPresetOverride = null;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    if (Math.abs(this.camera.aspect - width / height) > 0.01) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    }

    // 1. Resolve semantic focus + active 3D coordinate
    const focus = PresentationFocusController.resolve({
      mode: state.mode,
      researchPhase: state.researchPhase,
      faceState: state.faceState,
      isSpeaking: state.isSpeaking,
      presentation: state.activePresentation,
      activeView: state.activeView,
      selectedCardId: state.selectedCardId,
      hasSelectedChartPoint: state.hasSelectedChartPoint,
      presenterGazeBias: state.presenterGazeBias,
      spokenText: state.spokenText,
    });

    const active3DSel = this.selectionMgr.getSelected();
    const compareTarget = this.selectionMgr.getCompareTarget();
    const activeTargetId = active3DSel?.id || focus.id;
    const hasWorldTarget = this.spatialUi.getAnchorWorldPosition(
      activeTargetId,
      focus.side,
      this.targetWorldProbe
    );
    let hasSecondaryTarget = compareTarget
      ? this.spatialUi.getAnchorWorldPosition(
          compareTarget.id,
          focus.side === 'left' ? 'right' : 'left',
          this.secondaryTargetWorldProbe
        )
      : false;

    const isComparisonContext =
      state.activeView === 'comparison' ||
      state.layoutType === 'comparison' ||
      focus.gestureIntent === 'connect';
    if (!hasSecondaryTarget && isComparisonContext) {
      hasSecondaryTarget = this.spatialUi.getAnchorWorldPosition(
        'comparison_alt',
        focus.side === 'left' ? 'right' : 'left',
        this.secondaryTargetWorldProbe
      );
      if (!hasSecondaryTarget) {
        this.secondaryTargetWorldProbe.set(
          this.targetWorldProbe.x <= 0 ? 0.85 : -0.85,
          1.22,
          -0.32
        );
        hasSecondaryTarget = true;
      }
    }

    // 2. Unified Camera Orchestration (presets + focused 3D object framing + user orbit/zoom)
    const effectivePreset =
      this.activeFocusPresetOverride && active3DSel
        ? this.activeFocusPresetOverride
        : focus.cameraPreset;

    this.cameraCtrl.update(this.camera, {
      dt,
      elapsed: this.elapsed,
      mode: state.mode,
      researchPhase: state.researchPhase,
      faceState: state.faceState,
      cameraPreset: effectivePreset,
      focusedWorldPos: hasWorldTarget ? this.targetWorldProbe : null,
      hasFocusedObject: Boolean(active3DSel && this.activeFocusPresetOverride),
      aspect: width / height,
      viewportWidth: window.innerWidth,
      pointerNorm: this.pointerNorm,
      reducedMotion: state.reducedMotion,
    });

    // 3. Presentation speech cue & beat envelope
    const cue = this.awarenessCtrl.resolve({
      mode: state.mode,
      faceState: state.faceState,
      researchPhase: state.researchPhase,
      layoutType: state.layoutType,
      activeView: state.activeView,
      presenterPosture: state.presenterPosture,
      presenterGazeBias: state.presenterGazeBias,
      selectedCardId: state.selectedCardId,
      hasSelectedChartPoint: state.hasSelectedChartPoint,
      activeSentenceIndex: state.activeSentenceIndex,
      spokenText: state.spokenText,
      lastUserMessage: state.lastUserMessage,
    });

    const gestureEnvelope = this.speechSync.update({
      dt,
      mode: state.mode,
      faceState: state.faceState,
      isSpeaking: state.isSpeaking,
      isPausedForReading: state.isPausedForReading,
      speechAmplitude: state.speechAmplitude,
      presenterPosture: state.presenterPosture,
      cue,
      reducedMotion: state.reducedMotion,
    });

    // 4. Update ONLY the currently active lazy-loaded character adapter
    const selectionGlanceSide: 'left' | 'right' | 'center' =
      this.targetWorldProbe.x < -0.1
        ? 'left'
        : this.targetWorldProbe.x > 0.1
        ? 'right'
        : 'center';

    const animResult = this.activeAdapter
      ? this.activeAdapter.update({
          dt,
          elapsed: this.elapsed,
          mode: state.mode,
          researchPhase: state.researchPhase,
          faceState: state.faceState,
          expressionBlend: state.expressionBlend,
          isSpeaking: state.isSpeaking,
          speechAmplitude: state.speechAmplitude,
          acknowledgmentNonce: state.acknowledgmentNonce,
          presenterPosture: state.presenterPosture,
          focus,
          envelope: gestureEnvelope,
          targetWorldPos: this.targetWorldProbe,
          secondaryTargetWorldPos: hasSecondaryTarget ? this.secondaryTargetWorldProbe : null,
          hasActive3DSelection: Boolean(active3DSel),
          isComparingObjects: Boolean(compareTarget),
          pointerNorm: this.pointerNorm,
          pointerActive: this.pointerActive,
          lastPointerMoveAt: this.lastPointerMoveAt,
          contentGlanceSide: cue.glanceSide,
          contentGlanceNonce: cue.cueNonce,
          selectionGlanceNonce: this.selectionGlanceNonce,
          selectionGlanceSide,
          cameraPosition: this.camera.position,
          reducedMotion: state.reducedMotion,
          expressionAnimation: exprAnimPrefs,
          interaction: interactionPrefs,
        })
      : {
          handWorldPos: this.emptyHandProbe,
          handTetherActive: false,
          researchGlanceSide: 'center' as const,
        };

    // 5. Update all interactive 3D Panels, 3D Chart, 3D Diagram, 3D Knowledge Graph & Subject 3D Explainer
    this.spatialUi.update({
      dt,
      elapsed: this.elapsed,
      mode: state.mode,
      theme: state.theme,
      researchPhase: state.researchPhase,
      activeView: state.activeView,
      presentation: state.activePresentation,
      discoveredSources: state.discoveredSources,
      activeTargetId,
      compareTargetId: compareTarget?.id || null,
      hoveredTargetId: this.selectionMgr.getHovered()?.id || null,
      activeProcessStepIndex: state.activeProcessStepIndex,
      connectionPairs: state.connectionPairs,
      handWorldPos: animResult.handWorldPos,
      handTetherActive: animResult.handTetherActive,
      simulationParams: this.simParams,
      exploded: this.explodedModel,
      isolatedObjectId: this.isolatedObjectId,
      hiddenObjectIds: this.hiddenObjectIds,
      viewportWidth: window.innerWidth,
      reducedMotion: state.reducedMotion,
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });

    const curDomain = this.spatialUi.getExplainerDomain();
    if (curDomain !== this.lastDomain) {
      this.lastDomain = curDomain;
      cbs.onDomainResolved?.(curDomain);
    }

    // 7. Throttled world->screen projection for hovered or selected 3D element callout
    if (cbs.onProjectedCallout && now - this.lastCalloutEmitAt > 64) {
      this.lastCalloutEmitAt = now;
      const badgeTarget = this.selectionMgr.getHovered() || this.selectionMgr.getSelected();
      if (badgeTarget && state.mode === 'intelligence') {
        const ok = this.spatialUi.getAnchorWorldPosition(
          badgeTarget.id,
          'right',
          this.projectProbe
        );
        if (ok) {
          this.projectProbe.y += 0.16;
          this.projectProbe.project(this.camera);
          const sx = ((this.projectProbe.x + 1) / 2) * width;
          const sy = (-(this.projectProbe.y - 1) / 2) * height;
          cbs.onProjectedCallout({
            info: badgeTarget,
            x: sx,
            y: sy,
            visible: this.projectProbe.z < 1 && sx > 32 && sx < width - 32 && sy > 32 && sy < height - 32,
          });
        } else {
          cbs.onProjectedCallout(null);
        }
      } else {
        cbs.onProjectedCallout(null);
      }
    }

    // 8. Studio -> Spatial Laboratory Lighting Shift (honors Cinematic/Balanced/Compact style)
    const inLab =
      state.mode === 'intelligence' ||
      (state.researchPhase !== 'idle' && state.researchPhase !== 'followup');
    const eco = this.renderCtrl.isEcoActive(this.isSoftwareGl, state.renderQuality);
    const cinematicBoost = interactionPrefs.visualPresentationStyle === 'cinematic' ? 1.25 : 1.0;

    this.holoFillLight.intensity = THREE.MathUtils.damp(
      this.holoFillLight.intensity,
      inLab && !eco ? (state.theme === 'dark' ? 0.62 : 0.28) * cinematicBoost : 0,
      4.5,
      dt
    );
    this.stageGridMat.opacity = THREE.MathUtils.damp(
      this.stageGridMat.opacity,
      inLab ? (state.theme === 'dark' ? 0.72 : 0.42) : 0,
      4.5,
      dt
    );

    this.tmpColor.copy(this.neutralRimColorLight);
    if (inLab) {
      this.tmpColor.lerp(this.labRimColor, state.theme === 'dark' ? 0.48 : 0.24);
    }
    this.rimLight.color.lerp(this.tmpColor, Math.min(1, dt * 4));

    const shadowScale = state.mode === 'intelligence' ? 0.96 : 0.86;
    this.contactShadowPlane.scale.set(shadowScale, 1, shadowScale);

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    this.disposed = true;
    this.loadRequestSeq++;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this.handleResize);
    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('pointerdown', this.handlePointerDown);
      canvas.removeEventListener('pointermove', this.handlePointerMove);
      canvas.removeEventListener('pointerup', this.handlePointerUp);
      canvas.removeEventListener('pointercancel', this.handlePointerLeave);
      canvas.removeEventListener('pointerleave', this.handlePointerLeave);
      canvas.removeEventListener('wheel', this.handleWheel);
      canvas.removeEventListener('dblclick', this.handleDoubleClick);
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.remove();
    }

    this.spatialUi?.dispose();
    this.characterHostGroup.clear();
    this.activeAdapter?.dispose();
    this.activeAdapter = null;
    this.floorMaterial?.dispose();
    this.stageGridPlane?.geometry?.dispose();
    this.stageGridMat?.dispose();
    this.stageGridTex?.dispose();
    this.contactShadowPlane?.geometry?.dispose();
    (this.contactShadowPlane?.material as THREE.Material)?.dispose();
    this.contactShadowTex?.dispose();
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer?.dispose();
  }
}
