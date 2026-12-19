import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Theme } from '../types';
import {
  createDynamicMouthGeometry,
  DynamicMouthGeometryBundle,
} from '../engines/ExpressionTransitionEngine';

export interface RobotRigHandles {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  eyeLeftGroup: THREE.Group;
  eyeRightGroup: THREE.Group;
  pupilLeft: THREE.Group;
  pupilRight: THREE.Group;
  upperLidLeft: THREE.Group;
  upperLidRight: THREE.Group;
  lowerLidLeft: THREE.Group;
  lowerLidRight: THREE.Group;
  irisLeft: THREE.Mesh;
  irisRight: THREE.Mesh;
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
  mouthCurve: THREE.Mesh;
  mouthAperture: THREE.Mesh;
  mouthRigGroup: THREE.Group;
  mouthDynamic: DynamicMouthGeometryBundle;
  mouthLipMesh: THREE.Mesh;
  mouthCavityMesh: THREE.Mesh;
  collarIndicatorMat: THREE.MeshStandardMaterial;
  leftShoulderPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  leftWristPivot: THREE.Group;
  rightShoulderPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  rightWristPivot: THREE.Group;
  leftHandGroup?: THREE.Group;
  rightHandGroup?: THREE.Group;
  leftThumbPivot?: THREE.Group;
  leftIndexPivot?: THREE.Group;
  leftFingersPivot?: THREE.Group;
  rightThumbPivot?: THREE.Group;
  rightIndexPivot?: THREE.Group;
  rightFingersPivot?: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  ceramicMat: THREE.MeshPhysicalMaterial;
  titaniumMat: THREE.MeshStandardMaterial;
  dispose: () => void;
  setTheme: (theme: Theme) => void;
}

/**
 * Generates an environment-independent rounded-rectangle studio softbox reflection texture
 * (matching the crisp rectangular highlights inside Reference Image 1's glossy black eyes).
 */
function createSoftboxHighlightTexture(size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const halfW = 0.34;
  const halfH = 0.39;
  const cornerR = 0.1;
  const feather = 0.085;

  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const qx = Math.max(Math.abs(nx) - (halfW - cornerR), 0);
      const qy = Math.max(Math.abs(ny) - (halfH - cornerR), 0);
      const dist = Math.hypot(qx, qy) - cornerR;

      const t = THREE.MathUtils.clamp(1 - dist / feather, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      // Subtle top-to-bottom studio gradient falloff inside the softbox reflection
      const verticalFalloff = THREE.MathUtils.clamp(0.92 + ny * 0.08, 0.78, 1.0);
      const alpha = Math.round(smooth * verticalFalloff * 255);

      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft ambient-occlusion shadow gradient texture for the raised eye-rim seam
 * and the gentle under-chin shadow cast onto the white shoulders in Companion close-up.
 */
function createRadialAOTexture(
  size: number,
  r: number,
  g: number,
  b: number,
  peakAlpha: number,
  innerClearRadius = 0
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      let weight = 0;
      if (dist <= 1) {
        if (innerClearRadius > 0 && dist < innerClearRadius) {
          const innerT = THREE.MathUtils.clamp(dist / innerClearRadius, 0, 1);
          weight = innerT * innerT;
        } else {
          const outerT = THREE.MathUtils.clamp(
            1 - (dist - innerClearRadius) / Math.max(0.01, 1 - innerClearRadius),
            0,
            1
          );
          weight = outerT * outerT * (3 - 2 * outerT);
        }
      }
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(weight * peakAlpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the signature minimal matte-white Face AI character grounded flush at y = 0.
 *
 * Strictly reproduces both authoritative references with one unified 3D character:
 * 1. Companion Mode (Image 1 face): Large slightly organic spherical matte-white head
 *    over soft rounded shoulders with subtle chin AO shadow, two large circular glossy
 *    pure-black 3D eyes with subtle raised white/light-gray rims and curved rectangular
 *    white softbox highlights, seamless matte eyelids, and one tiny curved black smile.
 * 2. Presenter Mode (Image 2 body + Image 1 face): Compact plump pear torso, short
 *    rounded legs, seamless rounded arms, and sculpted 5-digit hands for natural waving,
 *    open-hand presentation, and pointing—while preserving the exact Image 1 face.
 */
export function buildRobot3DModel(): RobotRigHandles {
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometriesToDispose.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materialsToDispose.push(mat);
    return mat;
  };
  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    texturesToDispose.push(tex);
    return tex;
  };

  const softboxTex = trackTex(createSoftboxHighlightTexture(64));
  const eyeRimAOTex = trackTex(createRadialAOTexture(64, 146, 154, 168, 0.22, 0.74));
  const chinAOTex = trackTex(createRadialAOTexture(64, 40, 46, 58, 0.16, 0.0));

  // Soft designer matte-white finish matching Image 1's clean ceramic-matte white surface
  const ceramicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F7F8FA'),
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.02,
      clearcoatRoughness: 0.65,
      sheen: 0.2,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color('#FFFFFF'),
      reflectivity: 0.2,
      envMapIntensity: 0.42,
    })
  );

  // Seamless eyelid surface matching the head's matte-white finish so open lids blend invisibly
  const eyelidCeramicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F7F8FA'),
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.02,
      clearcoatRoughness: 0.65,
      sheen: 0.2,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color('#FFFFFF'),
      side: THREE.DoubleSide,
      envMapIntensity: 0.42,
    })
  );

  // Subtle light-pearl/off-white raised outer eye rim surrounding each glossy black eye
  const eyeRimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F8F9FC'),
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.45,
      envMapIntensity: 0.52,
    })
  );

  // Subtle socket ambient occlusion halo immediately beneath the raised eye rim
  const eyeRimAOMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: eyeRimAOTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Soft under-chin ambient occlusion shadow on the upper shoulders
  const chinAOMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: chinAOTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Deep obsidian pure-black glossy 3D eye domes (zero silver/chrome mirror blowout)
  const glossyEyeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#020305'),
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.12,
      reflectivity: 0.08,
      envMapIntensity: 0.05,
    })
  );

  // Crisp curved rectangular white softbox reflections riding cleanly on the eye dome
  const eyeGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: softboxTex,
      color: new THREE.Color('#FFFFFF'),
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      toneMapped: false,
    })
  );

  const eyeSecondaryGlintMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: softboxTex,
      color: new THREE.Color('#F4F7FF'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      toneMapped: false,
    })
  );

  // Compatibility handle retained cleanly
  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#EFF1F5'),
      roughness: 0.62,
      metalness: 0.0,
    })
  );

  const mouthLipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#040507'),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.03,
    })
  );

  const mouthCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#020305'),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.02,
    })
  );

  const collarIndicatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#EAECEF'),
      emissive: new THREE.Color('#3B82F6'),
      emissiveIntensity: 0.0,
      roughness: 0.6,
      metalness: 0.0,
    })
  );

  const root = new THREE.Group();
  root.name = 'FaceAIRobotRoot';

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'BodyPivot';
  root.add(bodyPivot);

  const enableShadows = (obj: THREE.Object3D, cast = true, receive = true) => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = cast;
        child.receiveShadow = receive;
      }
    });
  };

  // ============================================================================
  // 1. SHORT CHUNKY ROUNDED LEGS (grounded flush at y = 0.0 -> 0.295, Ref 2)
  // ============================================================================
  const legPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.098, 0.002),
    new THREE.Vector2(0.125, 0.026),
    new THREE.Vector2(0.13, 0.098),
    new THREE.Vector2(0.129, 0.2),
    new THREE.Vector2(0.131, 0.282),
    new THREE.Vector2(0.0, 0.295),
  ];
  const rawLegGeo = new THREE.LatheGeometry(legPoints, 36, -Math.PI, Math.PI * 2);
  const legGeo = trackGeo(mergeVertices(rawLegGeo, 1e-4));
  rawLegGeo.dispose();
  legGeo.computeVertexNormals();

  const createLeg = (xOffset: number, name: string) => {
    const legGroup = new THREE.Group();
    legGroup.name = name;
    legGroup.position.set(xOffset, 0, 0);

    const legMesh = new THREE.Mesh(legGeo, ceramicMat);
    legMesh.scale.set(1.0, 1.0, 0.96);
    legGroup.add(legMesh);
    enableShadows(legGroup, true, true);
    return legGroup;
  };

  const leftLegPivot = createLeg(-0.132, 'LeftLeg');
  const rightLegPivot = createLeg(0.132, 'RightLeg');
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // ============================================================================
  // 2. PLUMP PEAR-SHAPED SEAMLESS MATTE-WHITE TORSO (y = 0.22 -> 0.896, Ref 2)
  // ============================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'TorsoGroup';
  bodyPivot.add(torsoGroup);

  const torsoProfile = [
    new THREE.Vector2(0.0, 0.22),
    new THREE.Vector2(0.194, 0.23),
    new THREE.Vector2(0.284, 0.285),
    new THREE.Vector2(0.324, 0.372),
    new THREE.Vector2(0.33, 0.478),
    new THREE.Vector2(0.304, 0.6),
    new THREE.Vector2(0.256, 0.72),
    new THREE.Vector2(0.204, 0.816),
    new THREE.Vector2(0.155, 0.874),
    new THREE.Vector2(0.092, 0.893),
    new THREE.Vector2(0.0, 0.896),
  ];
  const rawTorsoGeo = new THREE.LatheGeometry(torsoProfile, 56, -Math.PI, Math.PI * 2);
  const torsoGeo = trackGeo(mergeVertices(rawTorsoGeo, 1e-4));
  rawTorsoGeo.dispose();
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, ceramicMat);
  torsoMesh.scale.set(1.03, 1.0, 0.91);
  torsoGroup.add(torsoMesh);

  // Soft chin ambient occlusion shadow fading cleanly to 0 before the lower shoulder contour (Ref 1)
  const chinProfile = [
    new THREE.Vector2(0.0, 0.8975),
    new THREE.Vector2(0.093, 0.8945),
    new THREE.Vector2(0.1565, 0.8755),
    new THREE.Vector2(0.2055, 0.8175),
    new THREE.Vector2(0.2575, 0.7215),
  ];
  const chinAOGeo = trackGeo(new THREE.LatheGeometry(chinProfile, 48, -Math.PI, Math.PI * 2));
  const chinPosAttr = chinAOGeo.attributes.position;
  const chinUvAttr = chinAOGeo.attributes.uv;
  if (chinPosAttr && chinUvAttr) {
    for (let i = 0; i < chinPosAttr.count; i++) {
      const x = chinPosAttr.getX(i);
      const z = chinPosAttr.getZ(i);
      chinUvAttr.setXY(i, 0.5 + x / 0.58, 0.5 + (z - 0.02) / 0.58);
    }
    chinUvAttr.needsUpdate = true;
  }
  const chinAOMesh = new THREE.Mesh(chinAOGeo, chinAOMat);
  chinAOMesh.scale.set(1.03, 1.0, 0.91);
  chinAOMesh.castShadow = false;
  chinAOMesh.receiveShadow = false;
  torsoGroup.add(chinAOMesh);

  enableShadows(torsoGroup, true, true);

  // ============================================================================
  // 3. SEAMLESS SOFT NECK BRIDGE (tucked snugly inside chin crease, zero seams)
  // ============================================================================
  const neckPivot = new THREE.Group();
  neckPivot.name = 'NeckPivot';
  neckPivot.position.set(0, 0.88, 0);
  torsoGroup.add(neckPivot);

  const neckBridgeGeo = trackGeo(new THREE.CylinderGeometry(0.122, 0.148, 0.075, 32));
  const neckBridge = new THREE.Mesh(neckBridgeGeo, ceramicMat);
  neckBridge.position.y = 0.025;
  neckBridge.scale.set(1.03, 1.0, 0.91);
  neckPivot.add(neckBridge);

  enableShadows(neckPivot, true, true);

  // ============================================================================
  // 4. SIGNATURE ORGANIC SPHERICAL HEAD + GLOSSY BLACK EYES + RECTANGULAR HIGHLIGHTS
  // ============================================================================
  const headPivot = new THREE.Group();
  headPivot.name = 'HeadPivot';
  headPivot.position.set(0, 0.292, 0); // World head center y = 1.172
  neckPivot.add(headPivot);

  // High-density continuous parametric ovoid sphere (64 vertical x 72 radial, merged seam at back)
  const headLathePts: THREE.Vector2[] = [];
  const headSteps = 64;
  for (let i = 0; i <= headSteps; i++) {
    const t = i / headSteps; // 0 = bottom pole (-Y), 1 = top pole (+Y)
    const theta = -Math.PI / 2 + t * Math.PI;
    const baseR = Math.cos(theta) * 0.345;
    // Slight organic lower-cheek fullness so silhouette matches Reference Image 1's soft sphere
    const lowerCheek = Math.exp(-Math.pow((t - 0.36) / 0.24, 2)) * 0.012;
    const r = i === 0 || i === headSteps ? 0 : Math.max(0.001, baseR + lowerCheek);
    const y = Math.sin(theta) * 0.312 + Math.sin(theta) * 0.004;
    headLathePts.push(new THREE.Vector2(r, y));
  }
  const rawHeadGeo = new THREE.LatheGeometry(headLathePts, 72, -Math.PI, Math.PI * 2);
  const headShellGeo = trackGeo(mergeVertices(rawHeadGeo, 1e-4));
  rawHeadGeo.dispose();
  headShellGeo.computeVertexNormals();
  const headShell = new THREE.Mesh(headShellGeo, ceramicMat);
  headShell.scale.set(1.045, 0.985, 0.975);
  headPivot.add(headShell);

  // Large Circular Glossy Black 3D Eye Domes + Subtle Light Raised Rims + Soft AO Groove
  const eyeRimAOGeo = trackGeo(new THREE.CircleGeometry(0.092, 40));
  const eyeRimGeo = trackGeo(new THREE.TorusGeometry(0.072, 0.0082, 20, 48));
  const eyeDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.07, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.56)
  );
  // Orient dome apex toward +Z
  eyeDomeGeo.rotateX(Math.PI / 2);

  // Curved spherical-patch rectangular studio softbox reflections wrapping seamlessly around +Z
  const primaryHighlightGeo = trackGeo(
    new THREE.SphereGeometry(
      0.0708,
      16,
      12,
      Math.PI / 2 - 0.52,
      0.34,
      Math.PI / 2 - 0.48,
      0.46
    )
  );
  const secondaryHighlightGeo = trackGeo(
    new THREE.SphereGeometry(
      0.0707,
      14,
      10,
      Math.PI / 2 + 0.2,
      0.3,
      Math.PI / 2 - 0.44,
      0.42
    )
  );

  // Curved spherical-cap eyelids slightly proud of the black eye dome so they sweep cleanly on blinks
  const upperLidGeo = trackGeo(
    new THREE.SphereGeometry(0.0738, 30, 16, Math.PI * 0.05, Math.PI * 0.9, 0.02, Math.PI * 0.5)
  );
  const lowerLidGeo = trackGeo(
    new THREE.SphereGeometry(0.0738, 30, 16, Math.PI * 0.05, Math.PI * 0.9, Math.PI * 0.48, Math.PI * 0.48)
  );

  // Hidden compatibility iris mesh
  const hiddenIrisGeo = trackGeo(new THREE.CircleGeometry(0.004, 8));

  const buildSignatureEye = (x: number, sideRotY: number, name: string) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.name = name;
    eyeGroup.position.set(x, 0.024, 0.308);
    eyeGroup.rotation.y = sideRotY;

    // Soft ambient-occlusion shadow groove immediately beneath the raised outer rim (Ref 1)
    const rimAO = new THREE.Mesh(eyeRimAOGeo, eyeRimAOMat);
    rimAO.position.z = -0.001;
    rimAO.scale.set(0.99, 1.0, 1.0);
    rimAO.castShadow = false;
    rimAO.receiveShadow = false;

    // Subtle white/light-gray raised outer rim collar encircling the black eyeball
    const outerRim = new THREE.Mesh(eyeRimGeo, eyeRimMat);
    outerRim.scale.set(0.99, 1.0, 0.62);
    outerRim.position.z = 0.002;
    outerRim.castShadow = false;
    outerRim.receiveShadow = true;

    // Raised glossy pure-black 3D eyeball dome
    const eyeDome = new THREE.Mesh(eyeDomeGeo, glossyEyeMat);
    eyeDome.scale.set(0.99, 1.0, 0.56);
    eyeDome.position.z = 0.002;
    eyeDome.castShadow = false;
    eyeDome.receiveShadow = false;

    // Gaze-tracking curved rectangular softbox highlight group centered on eyeball origin
    const pupilGroup = new THREE.Group();
    pupilGroup.name = `${name}Pupil`;
    pupilGroup.position.set(0, 0, 0.002);
    pupilGroup.scale.set(0.99, 1.0, 0.56);

    const glintMain = new THREE.Mesh(primaryHighlightGeo, eyeGlintMat);
    const glintSub = new THREE.Mesh(secondaryHighlightGeo, eyeSecondaryGlintMat);

    const irisMesh = new THREE.Mesh(hiddenIrisGeo, glossyEyeMat);
    irisMesh.visible = false;

    pupilGroup.add(glintMain, glintSub, irisMesh);

    // Seamless matte-white curved 3D eyelids pivoting cleanly around the eye center
    const upperLidPivot = new THREE.Group();
    upperLidPivot.name = `${name}UpperLid`;
    upperLidPivot.position.set(0, 0, 0.002);
    const upperLidMesh = new THREE.Mesh(upperLidGeo, eyelidCeramicMat);
    upperLidMesh.scale.set(0.99, 1.01, 0.56);
    upperLidPivot.add(upperLidMesh);
    upperLidPivot.rotation.x = -1.35; // Completely retracted inside head when open
    upperLidPivot.visible = false;

    const lowerLidPivot = new THREE.Group();
    lowerLidPivot.name = `${name}LowerLid`;
    lowerLidPivot.position.set(0, 0, 0.002);
    const lowerLidMesh = new THREE.Mesh(lowerLidGeo, eyelidCeramicMat);
    lowerLidMesh.scale.set(0.99, 1.01, 0.56);
    lowerLidPivot.add(lowerLidMesh);
    lowerLidPivot.rotation.x = 1.35; // Completely retracted inside head when open
    lowerLidPivot.visible = false;

    eyeGroup.add(rimAO, outerRim, eyeDome, pupilGroup, upperLidPivot, lowerLidPivot);
    return {
      eyeGroup,
      pupilGroup,
      irisMesh,
      upperLidPivot,
      lowerLidPivot,
    };
  };

  const leftEyeBuilt = buildSignatureEye(-0.128, -0.24, 'LeftOpticalEye');
  const rightEyeBuilt = buildSignatureEye(0.128, 0.24, 'RightOpticalEye');
  headPivot.add(leftEyeBuilt.eyeGroup, rightEyeBuilt.eyeGroup);

  // Clean smooth forehead (zero eyebrows, zero extra facial markings)
  const hiddenBrowGeo = trackGeo(new THREE.BoxGeometry(0.01, 0.005, 0.005));
  const browLeft = new THREE.Mesh(hiddenBrowGeo, ceramicMat);
  browLeft.visible = false;
  browLeft.position.set(-0.128, 0.115, 0.28);
  const browRight = new THREE.Mesh(hiddenBrowGeo, ceramicMat);
  browRight.visible = false;
  browRight.position.set(0.128, 0.115, 0.28);
  headPivot.add(browLeft, browRight);

  // Clean curved black smile centered below the eyes (matching Image 1)
  const mouthRigGroup = new THREE.Group();
  mouthRigGroup.name = 'RobotDynamicMouthRig';
  mouthRigGroup.position.set(0, -0.088, 0.328);
  headPivot.add(mouthRigGroup);

  const mouthDynamic = createDynamicMouthGeometry(28, 10);
  trackGeo(mouthDynamic.lipGeometry);
  trackGeo(mouthDynamic.cavityGeometry);

  const mouthCavityMesh = new THREE.Mesh(mouthDynamic.cavityGeometry, mouthCavityMat);
  mouthLipMat.side = THREE.FrontSide;
  const mouthLipMesh = new THREE.Mesh(mouthDynamic.lipGeometry, mouthLipMat);
  mouthLipMesh.castShadow = false;
  mouthCavityMesh.castShadow = false;
  mouthRigGroup.add(mouthCavityMesh, mouthLipMesh);

  // Compatibility hidden mouth handles
  const dummyMouthGeo = trackGeo(new THREE.SphereGeometry(0.008, 8, 6));
  const mouthCurve = new THREE.Mesh(dummyMouthGeo, mouthLipMat);
  mouthCurve.visible = false;
  const mouthAperture = new THREE.Mesh(dummyMouthGeo, mouthCavityMat);
  mouthAperture.visible = false;
  headPivot.add(mouthCurve, mouthAperture);

  headShell.castShadow = true;
  headShell.receiveShadow = true;

  // ============================================================================
  // 5. SEAMLESS THICK PLUSH ARMS & ARTICULATED SCULPTED HANDS (Ref 2 silhouette)
  // ============================================================================
  const shoulderBlendGeo = trackGeo(new THREE.SphereGeometry(0.076, 24, 20));

  const upperArmPoints = [
    new THREE.Vector2(0.0, 0.028),
    new THREE.Vector2(0.082, 0.0),
    new THREE.Vector2(0.086, -0.055),
    new THREE.Vector2(0.082, -0.14),
    new THREE.Vector2(0.074, -0.168),
    new THREE.Vector2(0.0, -0.18),
  ];
  const rawUpperArmGeo = new THREE.LatheGeometry(upperArmPoints, 30, -Math.PI, Math.PI * 2);
  const upperArmGeo = trackGeo(mergeVertices(rawUpperArmGeo, 1e-4));
  rawUpperArmGeo.dispose();
  upperArmGeo.computeVertexNormals();

  const elbowBlendGeo = trackGeo(new THREE.SphereGeometry(0.076, 22, 18));

  const forearmPoints = [
    new THREE.Vector2(0.0, 0.024),
    new THREE.Vector2(0.076, 0.0),
    new THREE.Vector2(0.078, -0.062),
    new THREE.Vector2(0.072, -0.136),
    new THREE.Vector2(0.064, -0.162),
    new THREE.Vector2(0.0, -0.172),
  ];
  const rawForearmGeo = new THREE.LatheGeometry(forearmPoints, 30, -Math.PI, Math.PI * 2);
  const forearmGeo = trackGeo(mergeVertices(rawForearmGeo, 1e-4));
  rawForearmGeo.dispose();
  forearmGeo.computeVertexNormals();

  // Sculpted matte-white soft hand + plump thumb + 4 soft finger lobes (Ref 2)
  const wristBlendGeo = trackGeo(new THREE.SphereGeometry(0.063, 20, 16));
  const palmGeo = trackGeo(new THREE.SphereGeometry(0.06, 24, 20));
  const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.019, 0.044, 10, 16));
  fingerGeo.translate(0, -0.027, 0);

  const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.021, 0.036, 10, 16));
  thumbGeo.translate(0, -0.021, 0);

  const createArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = side < 0 ? 'LeftShoulderPivot' : 'RightShoulderPivot';
    // Tucked smoothly along upper-mid pear slope so Companion close-up has clean shoulders
    shoulderPivot.position.set(side * 0.226, 0.728, 0.006);

    const shoulderCap = new THREE.Mesh(shoulderBlendGeo, ceramicMat);
    shoulderCap.scale.set(0.96, 1.0, 0.92);
    const upperArm = new THREE.Mesh(upperArmGeo, ceramicMat);
    shoulderPivot.add(shoulderCap, upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.name = side < 0 ? 'LeftElbowPivot' : 'RightElbowPivot';
    elbowPivot.position.set(0, -0.158, 0);
    shoulderPivot.add(elbowPivot);

    const elbowCap = new THREE.Mesh(elbowBlendGeo, ceramicMat);
    elbowCap.scale.set(0.96, 0.98, 0.94);
    const forearm = new THREE.Mesh(forearmGeo, ceramicMat);
    elbowPivot.add(elbowCap, forearm);

    const wristPivot = new THREE.Group();
    wristPivot.name = side < 0 ? 'LeftWristPivot' : 'RightWristPivot';
    wristPivot.position.set(0, -0.154, 0.002);
    elbowPivot.add(wristPivot);

    const wristCap = new THREE.Mesh(wristBlendGeo, ceramicMat);
    wristCap.scale.set(0.86, 0.9, 0.94);

    const handGroup = new THREE.Group();
    handGroup.name = side < 0 ? 'LeftHandGroup' : 'RightHandGroup';
    handGroup.position.set(0, -0.028, 0.002);

    const palm = new THREE.Mesh(palmGeo, ceramicMat);
    palm.scale.set(0.68, 0.98, 1.02);

    const thumbPivot = new THREE.Group();
    thumbPivot.name = side < 0 ? 'LeftThumbPivot' : 'RightThumbPivot';
    thumbPivot.position.set(side * -0.008, 0.005, 0.044);
    const thumbMesh = new THREE.Mesh(thumbGeo, ceramicMat);
    thumbPivot.add(thumbMesh);
    thumbPivot.rotation.set(-0.62, 0, side * 0.16);

    const indexPivot = new THREE.Group();
    indexPivot.name = side < 0 ? 'LeftIndexPivot' : 'RightIndexPivot';
    indexPivot.position.set(0.0, -0.036, 0.031);
    const indexMesh = new THREE.Mesh(fingerGeo, ceramicMat);
    indexMesh.scale.set(0.96, 1.04, 0.96);
    indexPivot.add(indexMesh);
    indexPivot.rotation.set(0.18, 0, side * -0.08);

    const fingersPivot = new THREE.Group();
    fingersPivot.name = side < 0 ? 'LeftFingersPivot' : 'RightFingersPivot';
    fingersPivot.position.set(0.0, -0.038, -0.005);

    const middleFinger = new THREE.Mesh(fingerGeo, ceramicMat);
    middleFinger.position.set(0, 0, 0.012);
    middleFinger.scale.set(0.98, 1.08, 0.98);

    const ringFinger = new THREE.Mesh(fingerGeo, ceramicMat);
    ringFinger.position.set(0, 0.003, -0.014);
    ringFinger.scale.set(0.94, 0.98, 0.94);
    ringFinger.rotation.x = -0.14;

    const pinkyFinger = new THREE.Mesh(fingerGeo, ceramicMat);
    pinkyFinger.position.set(0, 0.008, -0.034);
    pinkyFinger.scale.set(0.86, 0.82, 0.86);
    pinkyFinger.rotation.x = -0.26;

    fingersPivot.add(middleFinger, ringFinger, pinkyFinger);
    fingersPivot.rotation.set(0.22, 0, side * -0.12);

    handGroup.add(palm, thumbPivot, indexPivot, fingersPivot);
    wristPivot.add(wristCap, handGroup);

    shoulderPivot.rotation.z = side * 0.24;
    elbowPivot.rotation.x = -0.14;

    enableShadows(shoulderPivot, true, true);
    return {
      shoulderPivot,
      elbowPivot,
      wristPivot,
      handGroup,
      thumbPivot,
      indexPivot,
      fingersPivot,
    };
  };

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  torsoGroup.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  const setTheme = (theme: Theme) => {
    if (theme === 'dark') {
      ceramicMat.color.set('#E8EBF2');
      eyelidCeramicMat.color.set('#E8EBF2');
      eyeRimMat.color.set('#F5F7FC');
      eyeRimAOMat.opacity = 0.88;
      chinAOMat.opacity = 0.9;
      ceramicMat.envMapIntensity = 0.44;
      eyelidCeramicMat.envMapIntensity = 0.44;
    } else {
      ceramicMat.color.set('#F7F8FA');
      eyelidCeramicMat.color.set('#F7F8FA');
      eyeRimMat.color.set('#F8F9FC');
      eyeRimAOMat.opacity = 1.0;
      chinAOMat.opacity = 1.0;
      ceramicMat.envMapIntensity = 0.42;
      eyelidCeramicMat.envMapIntensity = 0.42;
    }
  };

  const dispose = () => {
    for (const g of geometriesToDispose) g.dispose();
    for (const m of materialsToDispose) m.dispose();
    for (const t of texturesToDispose) t.dispose();
  };

  return {
    root,
    bodyPivot,
    torsoGroup,
    neckPivot,
    headPivot,
    eyeLeftGroup: leftEyeBuilt.eyeGroup,
    eyeRightGroup: rightEyeBuilt.eyeGroup,
    pupilLeft: leftEyeBuilt.pupilGroup,
    pupilRight: rightEyeBuilt.pupilGroup,
    upperLidLeft: leftEyeBuilt.upperLidPivot,
    upperLidRight: rightEyeBuilt.upperLidPivot,
    lowerLidLeft: leftEyeBuilt.lowerLidPivot,
    lowerLidRight: rightEyeBuilt.lowerLidPivot,
    irisLeft: leftEyeBuilt.irisMesh,
    irisRight: rightEyeBuilt.irisMesh,
    browLeft,
    browRight,
    mouthCurve,
    mouthAperture,
    mouthRigGroup,
    mouthDynamic,
    mouthLipMesh,
    mouthCavityMesh,
    collarIndicatorMat,
    leftShoulderPivot: leftArm.shoulderPivot,
    leftElbowPivot: leftArm.elbowPivot,
    leftWristPivot: leftArm.wristPivot,
    rightShoulderPivot: rightArm.shoulderPivot,
    rightElbowPivot: rightArm.elbowPivot,
    rightWristPivot: rightArm.wristPivot,
    leftHandGroup: leftArm.handGroup,
    rightHandGroup: rightArm.handGroup,
    leftThumbPivot: leftArm.thumbPivot,
    leftIndexPivot: leftArm.indexPivot,
    leftFingersPivot: leftArm.fingersPivot,
    rightThumbPivot: rightArm.thumbPivot,
    rightIndexPivot: rightArm.indexPivot,
    rightFingersPivot: rightArm.fingersPivot,
    leftLegPivot,
    rightLegPivot,
    ceramicMat,
    titaniumMat,
    dispose,
    setTheme,
  };
}
