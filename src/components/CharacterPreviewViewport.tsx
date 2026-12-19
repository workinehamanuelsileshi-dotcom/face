import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CharacterProfileId,
  CompanionEmotion,
  ExpressionAnimationPreferences,
  InteractionPreferences,
  PresentationFocusTarget,
  Theme,
} from '../types';
import { CharacterAdapter, loadCharacterAdapter } from '../3d/CharacterRigAdapter';
import { GestureEnvelope } from '../controllers/SpeechGestureSynchronizer';
import { SpatialPresenterCharacter } from './SpatialPresenterCharacter';

interface CharacterPreviewViewportProps {
  characterId: CharacterProfileId;
  theme: Theme;
  emotion: CompanionEmotion;
  expressionAnimation: ExpressionAnimationPreferences;
  interaction: InteractionPreferences;
  isSpeakingPreview: boolean;
  reactionNonce: number;
}

const DEFAULT_ENVELOPE: GestureEnvelope = {
  beatIntensity: 0,
  emphasisHold: 0,
  activeSide: 'center',
  style: 'neutral',
  behaviorContext: 'neutral',
};

const DEFAULT_FOCUS_TARGET: PresentationFocusTarget = {
  id: null,
  side: 'center',
  kind: 'none',
  cameraPreset: 'closeup',
  highlightIndex: 0,
  gestureIntent: 'relaxed',
};

const PREVIEW_FRAMING: Record<
  CharacterProfileId,
  { lookY: number; posY: number; posZ: number }
> = {
  'face-ai-default': { lookY: 1.13, posY: 1.16, posZ: 1.36 },
};

export const CharacterPreviewViewport: React.FC<CharacterPreviewViewportProps> = ({
  characterId,
  theme,
  emotion,
  expressionAnimation,
  interaction,
  isSpeakingPreview,
  reactionNonce,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const liveRef = useRef({
    characterId,
    theme,
    emotion,
    expressionAnimation,
    interaction,
    isSpeakingPreview,
    reactionNonce,
  });

  useEffect(() => {
    liveRef.current = {
      characterId,
      theme,
      emotion,
      expressionAnimation,
      interaction,
      isSpeakingPreview,
      reactionNonce,
    };
  }, [
    characterId,
    theme,
    emotion,
    expressionAnimation,
    interaction,
    isSpeakingPreview,
    reactionNonce,
  ]);

  const adapterRef = useRef<CharacterAdapter | null>(null);
  const sceneThemeRef = useRef<{
    scene: THREE.Scene;
    ambient: THREE.AmbientLight;
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);

  useEffect(() => {
    adapterRef.current?.setTheme(theme);
    const st = sceneThemeRef.current;
    if (!st) return;
    st.scene.background = new THREE.Color(theme === 'dark' ? 0x10141c : 0xf2f4f8);
    st.ambient.intensity = theme === 'dark' ? 0.58 : 0.72;
    st.hemi.intensity = theme === 'dark' ? 0.6 : 0.76;
    st.key.intensity = theme === 'dark' ? 1.48 : 1.62;
    st.rim.intensity = theme === 'dark' ? 0.76 : 0.58;
  }, [theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(240, container.clientWidth || 360);
    const height = Math.max(180, container.clientHeight || 220);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      liveRef.current.theme === 'dark' ? 0x10141c : 0xf2f4f8
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 30);
    const framing = PREVIEW_FRAMING[liveRef.current.characterId];
    camera.position.set(0, framing.posY, framing.posZ);
    camera.lookAt(0, framing.lookY, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.68);
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0x9aa4b6, 0.72);
    const key = new THREE.DirectionalLight(0xfff9f2, 1.58);
    key.position.set(2.4, 3.2, 3.6);
    const rim = new THREE.DirectionalLight(0xcbe2ff, 0.68);
    rim.position.set(-2.5, 2.2, -2.4);

    scene.add(ambient, hemi, key, rim);
    sceneThemeRef.current = { scene, ambient, hemi, key, rim };

    const host = new THREE.Group();
    scene.add(host);

    let disposed = false;
    let loadedId: CharacterProfileId | null = null;
    let loadSeq = 0;

    const loadRequested = (nextId: CharacterProfileId) => {
      if (loadedId === nextId && adapterRef.current) return;
      const reqId = ++loadSeq;
      loadCharacterAdapter(nextId, liveRef.current.theme).then((nextAdapter) => {
        if (disposed || reqId !== loadSeq) {
          nextAdapter.dispose();
          return;
        }
        if (adapterRef.current) {
          host.remove(adapterRef.current.root);
          adapterRef.current.dispose();
        }
        adapterRef.current = nextAdapter;
        loadedId = nextId;
        host.add(nextAdapter.root);
      });
    };

    loadRequested(liveRef.current.characterId);

    const pointerNorm = { x: 0, y: 0 };
    let pointerActive = false;
    let lastPointerMoveAt = 0;
    let orbitYaw = 0;
    let orbitTargetYaw = 0;
    let dragging = false;
    let dragStartX = 0;
    let dragStartYaw = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNorm.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNorm.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerActive = true;
      lastPointerMoveAt = performance.now();
      if (dragging) {
        const deltaX = (e.clientX - dragStartX) / rect.width;
        orbitTargetYaw = Math.max(-0.65, Math.min(0.65, dragStartYaw + deltaX * 1.4));
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      dragStartX = e.clientX;
      dragStartYaw = orbitTargetYaw;
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onPointerLeave = () => {
      dragging = false;
      pointerActive = false;
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(160, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    const targetWorldPos = new THREE.Vector3(0, 1.32, 0.5);
    const camPosVec = new THREE.Vector3();
    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;

      const cur = liveRef.current;
      if (cur.characterId !== loadedId) {
        loadRequested(cur.characterId);
      }

      const f = PREVIEW_FRAMING[cur.characterId];
      if (!dragging && !pointerActive) {
        orbitTargetYaw += (0 - orbitTargetYaw) * Math.min(1, dt * 1.8);
      }
      orbitYaw += (orbitTargetYaw - orbitYaw) * Math.min(1, dt * 6);
      camera.position.set(
        Math.sin(orbitYaw) * f.posZ,
        f.posY,
        Math.cos(orbitYaw) * f.posZ
      );
      camera.lookAt(0, f.lookY, 0);
      camPosVec.copy(camera.position);

      const amp = cur.isSpeakingPreview
        ? 0.28 + Math.max(0, Math.sin(elapsed * 11.5) * 0.45 + Math.sin(elapsed * 6.2) * 0.22)
        : 0;

      adapterRef.current?.update({
        dt,
        elapsed,
        mode: 'companion',
        researchPhase: 'idle',
        faceState: cur.isSpeakingPreview ? 'speaking' : 'idle',
        expressionBlend: {
          primary: cur.emotion,
          intensity: 0.96,
        },
        isSpeaking: cur.isSpeakingPreview,
        speechAmplitude: Math.min(1, amp),
        acknowledgmentNonce: cur.reactionNonce,
        presenterPosture: 'neutral',
        focus: DEFAULT_FOCUS_TARGET,
        envelope: DEFAULT_ENVELOPE,
        targetWorldPos,
        secondaryTargetWorldPos: null,
        hasActive3DSelection: false,
        isComparingObjects: false,
        pointerNorm,
        pointerActive,
        lastPointerMoveAt,
        contentGlanceSide: 'center',
        contentGlanceNonce: 0,
        selectionGlanceNonce: 0,
        selectionGlanceSide: 'center',
        cameraPosition: camPosVec,
        reducedMotion: false,
        expressionAnimation: cur.expressionAnimation,
        interaction: cur.interaction,
      });

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      if (adapterRef.current) {
        host.remove(adapterRef.current.root);
        adapterRef.current.dispose();
        adapterRef.current = null;
      }
      sceneThemeRef.current = null;
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      container.innerHTML = '';
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="h-[220px] w-full rounded-xl overflow-hidden flex items-center justify-center bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
        <SpatialPresenterCharacter
          characterId={characterId}
          state={isSpeakingPreview ? 'speaking' : 'idle'}
          theme={theme}
          expressionBlend={{ primary: emotion, intensity: 0.95 }}
          speechAmplitude={isSpeakingPreview ? 0.55 : 0}
          isSpeaking={isSpeakingPreview}
          acknowledgmentNonce={reactionNonce}
          characterScale={0.78}
          bodyReveal={0}
          presenterGazeBias={{ x: 0, y: 0 }}
          presenterPosture="neutral"
          reducedMotion={false}
          onSingleTap={() => {}}
          onInterruptSpeaking={() => {}}
        />
      </div>
    );
  }

  return (
    <div className="relative h-[220px] w-full rounded-xl overflow-hidden border border-black/10 dark:border-white/10">
      <div
        ref={containerRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Live interactive 3D character preview"
      />
      <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-black/45 dark:text-white/45 select-none">
        Drag to inspect
      </span>
    </div>
  );
};
