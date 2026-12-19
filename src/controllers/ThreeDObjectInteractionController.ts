import * as THREE from 'three';
import { SpatialSelectionInfo } from '../types';
import { CameraOrchestrationController } from './CameraOrchestrationController';
import { SpatialLayoutController } from './SpatialLayoutController';

export interface InteractiveSceneTargets {
  panelColliders: THREE.Object3D[];
  chartColliders: THREE.Object3D[];
  diagramColliders: THREE.Object3D[];
  explainerColliders: THREE.Object3D[];
  graphColliders: THREE.Object3D[];
}

export interface InteractionHooks {
  isSpeaking: boolean;
  onRobotTap: () => void;
  onRobotInterrupt: () => void;
  onHoverChange: (hovered: SpatialSelectionInfo | null) => void;
  onSelectObject: (selected: SpatialSelectionInfo | null) => void;
  onRotateModel: (modelId: string, deltaYaw: number, deltaPitch: number) => void;
}

type DragMode = 'none' | 'panel' | 'rotate_model' | 'orbit';

/**
 * Handles real 3D pointer, wheel, and touch interactions across the shared Three.js canvas:
 * - Click / Tap selection on 3D panels, 3D chart bars, 3D diagram nodes, 3D Knowledge Graph nodes, 3D Explainer sub-parts, and character
 * - Direct dragging of 3D spatial panels along view-aligned depth planes
 * - Direct dragging on 3D charts, diagrams, knowledge graphs, and Explainer models to rotate them
 * - Gentle empty-space orbit drag + mouse wheel & touch pinch zoom
 */
export class ThreeDObjectInteractionController {
  private raycaster = new THREE.Raycaster();
  private pointerVec = new THREE.Vector2();

  private activePointerId: number | null = null;
  private dragMode: DragMode = 'none';
  private dragSlotIndex = -1;
  private dragRotateModelId = '';
  private lastClientX = 0;
  private lastClientY = 0;
  private movedDistance = 0;

  private dragPlane = new THREE.Plane();
  private dragPrevWorld = new THREE.Vector3();
  private dragCurWorld = new THREE.Vector3();
  private dragDeltaWorld = new THREE.Vector3();
  private camDir = new THREE.Vector3();

  private lastHoverProbeAt = 0;
  private lastHoverCursor: 'pointer' | 'grab' | 'default' = 'default';
  private raycastPool: THREE.Object3D[] = [];
  private pinchStartDist: number | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();

  private updateNDC(clientX: number, clientY: number, dom: HTMLElement): void {
    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerVec.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
  }

  private raycastTargets(
    camera: THREE.Camera,
    targets: InteractiveSceneTargets
  ): THREE.Intersection | null {
    this.raycaster.setFromCamera(this.pointerVec, camera);
    const pool = this.raycastPool;
    pool.length = 0;
    pool.push(
      ...targets.explainerColliders,
      ...targets.graphColliders,
      ...targets.chartColliders,
      ...targets.diagramColliders,
      ...targets.panelColliders
    );
    if (pool.length === 0) return null;
    const hits = this.raycaster.intersectObjects(pool, false);
    return hits.length > 0 ? hits[0] : null;
  }

  handlePointerDown(
    e: PointerEvent,
    dom: HTMLElement,
    camera: THREE.Camera,
    targets: InteractiveSceneTargets
  ): void {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch initialization
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.dragMode = 'none';
      return;
    }

    this.activePointerId = e.pointerId;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    this.movedDistance = 0;

    this.updateNDC(e.clientX, e.clientY, dom);
    const hit = this.raycastTargets(camera, targets);

    if (hit) {
      const ud = hit.object.userData;
      if (ud.draggablePanel && typeof ud.spatialSlotIndex === 'number') {
        this.dragMode = 'panel';
        this.dragSlotIndex = ud.spatialSlotIndex;
        camera.getWorldDirection(this.camDir);
        this.dragPlane.setFromNormalAndCoplanarPoint(this.camDir.negate(), hit.point);
        this.dragPrevWorld.copy(hit.point);
        return;
      }
      if (ud.rotatableObjectId) {
        this.dragMode = 'rotate_model';
        this.dragRotateModelId = String(ud.rotatableObjectId);
        return;
      }
    }

    this.dragMode = 'orbit';
  }

  handlePointerMove(
    e: PointerEvent,
    dom: HTMLElement,
    camera: THREE.Camera,
    characterRoot: THREE.Object3D | null,
    targets: InteractiveSceneTargets,
    cameraCtrl: CameraOrchestrationController,
    layoutCtrl: SpatialLayoutController,
    hooks: InteractionHooks
  ): 'pointer' | 'grab' | 'grabbing' | 'default' {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 2-finger touch pinch zoom
    if (this.activePointers.size === 2 && this.pinchStartDist !== null) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const delta = (dist - this.pinchStartDist) * 0.008;
      if (Math.abs(delta) > 0.002) {
        cameraCtrl.adjustZoom(delta);
        this.pinchStartDist = dist;
      }
      return 'grabbing';
    }

    if (this.activePointerId === e.pointerId && this.dragMode !== 'none') {
      const dx = e.clientX - this.lastClientX;
      const dy = e.clientY - this.lastClientY;
      this.movedDistance += Math.hypot(dx, dy);
      this.lastClientX = e.clientX;
      this.lastClientY = e.clientY;

      if (this.movedDistance > 4) {
        if (this.dragMode === 'panel' && this.dragSlotIndex >= 0) {
          this.updateNDC(e.clientX, e.clientY, dom);
          this.raycaster.setFromCamera(this.pointerVec, camera);
          if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragCurWorld)) {
            this.dragDeltaWorld.subVectors(this.dragCurWorld, this.dragPrevWorld);
            layoutCtrl.applyPanelDrag(this.dragSlotIndex, this.dragDeltaWorld);
            this.dragPrevWorld.copy(this.dragCurWorld);
          }
          return 'grabbing';
        }

        if (this.dragMode === 'rotate_model') {
          hooks.onRotateModel(this.dragRotateModelId, dx * 0.011, dy * 0.006);
          return 'grabbing';
        }

        if (this.dragMode === 'orbit') {
          cameraCtrl.adjustOrbit(-dx * 0.0045, dy * 0.003);
          return 'grabbing';
        }
      }
    }

    // Throttled hover raycast (~30fps max) for responsive cursor & tooltip highlight
    const now = performance.now();
    if (now - this.lastHoverProbeAt < 32) {
      return this.lastHoverCursor;
    }
    this.lastHoverProbeAt = now;

    this.updateNDC(e.clientX, e.clientY, dom);
    const hit = this.raycastTargets(camera, targets);
    if (hit) {
      const sel = (hit.object.userData.spatialSelection || null) as SpatialSelectionInfo | null;
      hooks.onHoverChange(sel);
      this.lastHoverCursor = hit.object.userData.draggablePanel ? 'grab' : 'pointer';
      return this.lastHoverCursor;
    }

    hooks.onHoverChange(null);
    const characterHits = characterRoot
      ? this.raycaster.intersectObject(characterRoot, true)
      : [];
    this.lastHoverCursor = characterHits.length > 0 ? 'pointer' : 'default';
    return this.lastHoverCursor;
  }

  handlePointerUp(
    e: PointerEvent,
    dom: HTMLElement,
    camera: THREE.Camera,
    characterRoot: THREE.Object3D | null,
    targets: InteractiveSceneTargets,
    hooks: InteractionHooks
  ): void {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.pinchStartDist = null;
    }

    if (this.activePointerId !== e.pointerId) return;
    const wasTap = this.movedDistance <= 6;
    this.activePointerId = null;
    this.dragMode = 'none';
    this.dragSlotIndex = -1;

    if (!wasTap) return;

    this.updateNDC(e.clientX, e.clientY, dom);
    const hit = this.raycastTargets(camera, targets);
    if (hit && hit.object.userData.spatialSelection) {
      const sel = hit.object.userData.spatialSelection as SpatialSelectionInfo;
      hooks.onSelectObject(sel);
      return;
    }

    if (characterRoot) {
      this.raycaster.setFromCamera(this.pointerVec, camera);
      const characterHits = this.raycaster.intersectObject(characterRoot, true);
      if (characterHits.length > 0) {
        if (hooks.isSpeaking) {
          hooks.onRobotInterrupt();
        } else {
          hooks.onRobotTap();
        }
      }
    }
  }

  handleWheel(
    e: WheelEvent,
    cameraCtrl: CameraOrchestrationController
  ): void {
    if (Math.abs(e.deltaY) < 1) return;
    const step = THREE.MathUtils.clamp(-e.deltaY * 0.0014, -0.22, 0.22);
    cameraCtrl.adjustZoom(step);
  }

  resetPointerState(): void {
    this.activePointers.clear();
    this.activePointerId = null;
    this.dragMode = 'none';
    this.pinchStartDist = null;
    this.lastHoverCursor = 'default';
  }
}
