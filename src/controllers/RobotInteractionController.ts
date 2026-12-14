import * as THREE from 'three';
import { SpatialAnchorKind } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { SpatialInterfaceController } from './SpatialInterfaceController';

export interface RobotInteractionHit {
  cursor: 'pointer' | 'default';
  hoveredPanelId: string | null;
}

/**
 * Unified 3D raycasting for both the robotic presenter and surrounding interactive
 * 3D holographic panels. Clicking a 3D panel highlights and focuses the matching
 * research card/chart/source; clicking the robot interrupts speech or acknowledges.
 */
export class RobotInteractionController {
  private raycaster = new THREE.Raycaster();
  private pointerVec = new THREE.Vector2();
  private hoveredPanelId: string | null = null;

  handlePointerMove(
    nx: number,
    ny: number,
    camera: THREE.Camera,
    rig: RobotRigHandles,
    spatialUi: SpatialInterfaceController
  ): RobotInteractionHit {
    this.pointerVec.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerVec, camera);

    const panels = spatialUi.getInteractiveMeshes();
    if (panels.length > 0) {
      const panelHits = this.raycaster.intersectObjects(panels, false);
      if (panelHits.length > 0) {
        const hitId = String(panelHits[0].object.userData.spatialAnchorId || '');
        this.hoveredPanelId = hitId || null;
        return { cursor: 'pointer', hoveredPanelId: this.hoveredPanelId };
      }
    }

    this.hoveredPanelId = null;
    const robotHits = this.raycaster.intersectObject(rig.root, true);
    return {
      cursor: robotHits.length > 0 ? 'pointer' : 'default',
      hoveredPanelId: null,
    };
  }

  handlePointerLeave(): void {
    this.hoveredPanelId = null;
  }

  getHoveredPanelId(): string | null {
    return this.hoveredPanelId;
  }

  handleClick(
    nx: number,
    ny: number,
    camera: THREE.Camera,
    rig: RobotRigHandles,
    spatialUi: SpatialInterfaceController,
    actions: {
      isSpeaking: boolean;
      onRobotTap: () => void;
      onRobotInterrupt: () => void;
      onSelectSpatialTarget: (id: string, kind: SpatialAnchorKind) => void;
    }
  ): void {
    this.pointerVec.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerVec, camera);

    const panels = spatialUi.getInteractiveMeshes();
    if (panels.length > 0) {
      const panelHits = this.raycaster.intersectObjects(panels, false);
      if (panelHits.length > 0) {
        const anchorId = String(panelHits[0].object.userData.spatialAnchorId || '');
        const kind = (panelHits[0].object.userData.spatialAnchorKind || 'card') as SpatialAnchorKind;
        if (anchorId) {
          actions.onSelectSpatialTarget(anchorId, kind);
          return;
        }
      }
    }

    const robotHits = this.raycaster.intersectObject(rig.root, true);
    if (robotHits.length === 0) return;

    if (actions.isSpeaking) {
      actions.onRobotInterrupt();
    } else {
      actions.onRobotTap();
    }
  }
}
