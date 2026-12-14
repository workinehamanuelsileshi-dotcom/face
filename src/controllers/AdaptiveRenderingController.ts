import * as THREE from 'three';
import { RenderQualityMode } from '../types';

/**
 * Monitors frame latency, applies software-WebGL protection, pauses rendering
 * when the browser tab is hidden, and supports user-selectable High / Eco / Auto modes.
 */
export class AdaptiveRenderingController {
  private avgFrameMs = 16.6;
  private autoDownscaled = false;
  private activeQualityMode: RenderQualityMode = 'auto';

  shouldRender(): boolean {
    return typeof document === 'undefined' || !document.hidden;
  }

  sampleDelta(now: number, lastTime: number): number {
    const rawDt = (now - lastTime) / 1000;
    const clampedDt = Math.min(Math.max(rawDt, 0.001), 0.05);
    const frameMs = Math.min(rawDt * 1000, 120);
    this.avgFrameMs = this.avgFrameMs * 0.92 + frameMs * 0.08;
    return clampedDt;
  }

  isEcoActive(isSoftwareGl: boolean, qualityMode: RenderQualityMode): boolean {
    if (isSoftwareGl || qualityMode === 'eco') return true;
    if (qualityMode === 'high') return false;
    return this.autoDownscaled;
  }

  applyQualitySettings(
    renderer: THREE.WebGLRenderer,
    keyLight: THREE.DirectionalLight | null,
    isSoftwareGl: boolean,
    qualityMode: RenderQualityMode
  ): void {
    const modeChanged = qualityMode !== this.activeQualityMode;
    this.activeQualityMode = qualityMode;

    if (!isSoftwareGl && qualityMode === 'auto' && !this.autoDownscaled && this.avgFrameMs > 38) {
      this.autoDownscaled = true;
      renderer.setPixelRatio(1);
      if (keyLight) keyLight.castShadow = false;
      renderer.shadowMap.enabled = false;
      return;
    }

    if (!modeChanged) return;

    if (isSoftwareGl || qualityMode === 'eco') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      if (keyLight) keyLight.castShadow = false;
    } else if (qualityMode === 'high') {
      this.autoDownscaled = false;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      if (keyLight) keyLight.castShadow = true;
    } else {
      this.autoDownscaled = false;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      if (keyLight) keyLight.castShadow = true;
    }
  }
}
