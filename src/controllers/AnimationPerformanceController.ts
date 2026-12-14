import * as THREE from 'three';

/**
 * Monitors animation frame timing, clamps deltas safely, pauses rendering when
 * tab is hidden, and adapts pixel ratio gracefully on slower GPUs.
 */
export class AnimationPerformanceController {
  private avgFrameMs = 16.6;
  private downscaled = false;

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

  adaptQualityIfNeeded(
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean
  ): void {
    if (isSoftwareGl || this.downscaled) return;
    if (this.avgFrameMs > 38) {
      this.downscaled = true;
      renderer.setPixelRatio(1);
    }
  }
}
