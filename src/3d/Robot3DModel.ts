import * as THREE from 'three';
import { Theme } from '../types';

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
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
  mouthCurve: THREE.Mesh;
  mouthAperture: THREE.Mesh;
  collarIndicatorMat: THREE.MeshStandardMaterial;
  leftShoulderPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  leftWristPivot: THREE.Group;
  rightShoulderPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  rightWristPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  ceramicMat: THREE.MeshPhysicalMaterial;
  titaniumMat: THREE.MeshStandardMaterial;
  dispose: () => void;
  setTheme: (theme: Theme) => void;
}

/**
 * Builds the procedural Three.js 3D robotic character grounded at y = 0.
 * Preserves the exact recognizable rounded white Face AI silhouette while
 * providing anatomically coherent shoulder -> elbow -> wrist -> open-palm hand
 * joints for composed presenter gestures.
 */
export function buildRobot3DModel(): RobotRigHandles {
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometriesToDispose.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materialsToDispose.push(mat);
    return mat;
  };

  // Materials (varied physical roughness >= 0.25 delta between ceramic, titanium, and obsidian optics)
  const ceramicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F6F7FA'),
      roughness: 0.25,
      metalness: 0.04,
      clearcoat: 0.68,
      clearcoatRoughness: 0.16,
      reflectivity: 0.65,
      envMapIntensity: 0.85,
    })
  );

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#848C97'),
      roughness: 0.36,
      metalness: 0.84,
      envMapIntensity: 1.0,
    })
  );

  const obsidianTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#17191E'),
      roughness: 0.56,
      metalness: 0.34,
      envMapIntensity: 0.7,
    })
  );

  const eyeLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#07080B'),
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.54,
      envMapIntensity: 1.45,
    })
  );

  const eyeGlintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFFFFF'),
      emissive: new THREE.Color('#EEF3F9'),
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.0,
    })
  );

  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#323740'),
      roughness: 0.38,
      metalness: 0.45,
    })
  );

  const mouthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0F1116'),
      roughness: 0.28,
      metalness: 0.22,
    })
  );

  const collarIndicatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#647F9B'),
      emissive: new THREE.Color('#647F9B'),
      emissiveIntensity: 0.05,
      roughness: 0.3,
      metalness: 0.5,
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
  // 1. LEGS & GROUNDED FEET (bottom flush at y = 0.0)
  // ============================================================================
  const legPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.082, 0.0),
    new THREE.Vector2(0.094, 0.025),
    new THREE.Vector2(0.095, 0.09),
    new THREE.Vector2(0.088, 0.22),
    new THREE.Vector2(0.096, 0.34),
    new THREE.Vector2(0.0, 0.35),
  ];
  const legGeo = trackGeo(new THREE.LatheGeometry(legPoints, 32));
  legGeo.computeVertexNormals();

  const ankleRingGeo = trackGeo(new THREE.TorusGeometry(0.091, 0.006, 12, 32));
  ankleRingGeo.rotateX(Math.PI / 2);

  const solePadGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.082, 0.012, 28));

  const createLeg = (xOffset: number, name: string) => {
    const legGroup = new THREE.Group();
    legGroup.name = name;
    legGroup.position.set(xOffset, 0, 0);

    const legMesh = new THREE.Mesh(legGeo, ceramicMat);
    const ankleRing = new THREE.Mesh(ankleRingGeo, titaniumMat);
    ankleRing.position.y = 0.065;

    const solePad = new THREE.Mesh(solePadGeo, obsidianTrimMat);
    solePad.position.y = 0.006;

    legGroup.add(legMesh, ankleRing, solePad);
    enableShadows(legGroup, true, true);
    return legGroup;
  };

  const leftLegPivot = createLeg(-0.135, 'LeftLeg');
  const rightLegPivot = createLeg(0.135, 'RightLeg');
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // ============================================================================
  // 2. COMPACT SCULPTED TORSO (y = 0.31 -> 1.02)
  // ============================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'TorsoGroup';
  bodyPivot.add(torsoGroup);

  const torsoProfile = [
    new THREE.Vector2(0.0, 0.305),
    new THREE.Vector2(0.18, 0.315),
    new THREE.Vector2(0.255, 0.36),
    new THREE.Vector2(0.292, 0.45),
    new THREE.Vector2(0.3, 0.56),
    new THREE.Vector2(0.285, 0.69),
    new THREE.Vector2(0.258, 0.82),
    new THREE.Vector2(0.215, 0.93),
    new THREE.Vector2(0.145, 0.995),
    new THREE.Vector2(0.0, 1.01),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 48));
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, ceramicMat);
  torsoMesh.scale.set(1.03, 1.0, 0.91);
  torsoGroup.add(torsoMesh);

  const waistSeamGeo = trackGeo(new THREE.TorusGeometry(0.289, 0.0048, 12, 48));
  waistSeamGeo.rotateX(Math.PI / 2);
  const waistSeam = new THREE.Mesh(waistSeamGeo, titaniumMat);
  waistSeam.scale.set(1.03, 1.0, 0.91);
  waistSeam.position.y = 0.46;
  torsoGroup.add(waistSeam);

  const chestPlateRingGeo = trackGeo(new THREE.TorusGeometry(0.048, 0.004, 12, 32));
  const chestPlateRing = new THREE.Mesh(chestPlateRingGeo, titaniumMat);
  chestPlateRing.position.set(0, 0.75, 0.255);
  torsoGroup.add(chestPlateRing);

  const chestCoreDiskGeo = trackGeo(new THREE.CylinderGeometry(0.043, 0.043, 0.008, 32));
  chestCoreDiskGeo.rotateX(Math.PI / 2);
  const chestCoreDisk = new THREE.Mesh(chestCoreDiskGeo, ceramicMat);
  chestCoreDisk.position.set(0, 0.75, 0.252);
  torsoGroup.add(chestCoreDisk);

  enableShadows(torsoGroup, true, true);

  // ============================================================================
  // 3. ARTICULATED NECK GIMBAL & RESTRAINED COLLAR RING (y = 0.99 -> 1.12)
  // ============================================================================
  const neckPivot = new THREE.Group();
  neckPivot.name = 'NeckPivot';
  neckPivot.position.set(0, 1.01, 0);
  torsoGroup.add(neckPivot);

  const neckCollarGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.165, 0.04, 36));
  const neckCollar = new THREE.Mesh(neckCollarGeo, titaniumMat);
  neckCollar.position.y = 0.012;
  neckPivot.add(neckCollar);

  const neckColumnGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.105, 0.11, 32));
  const neckColumn = new THREE.Mesh(neckColumnGeo, obsidianTrimMat);
  neckColumn.position.y = 0.055;
  neckPivot.add(neckColumn);

  const statusRingGeo = trackGeo(new THREE.TorusGeometry(0.148, 0.0042, 12, 48));
  statusRingGeo.rotateX(Math.PI / 2);
  const statusRing = new THREE.Mesh(statusRingGeo, collarIndicatorMat);
  statusRing.position.y = 0.025;
  neckPivot.add(statusRing);

  enableShadows(neckPivot, true, true);

  // ============================================================================
  // 4. ICONIC ROUNDED CERAMIC HEAD + OPTICAL EYES + EXPRESSIVE MOUTH
  // ============================================================================
  const headPivot = new THREE.Group();
  headPivot.name = 'HeadPivot';
  headPivot.position.set(0, 0.36, 0);
  neckPivot.add(headPivot);

  const headShellGeo = trackGeo(new THREE.SphereGeometry(0.355, 56, 42));
  headShellGeo.computeVertexNormals();
  const headShell = new THREE.Mesh(headShellGeo, ceramicMat);
  headShell.scale.set(1.12, 0.95, 0.96);
  headPivot.add(headShell);

  const earRingGeo = trackGeo(new THREE.CylinderGeometry(0.078, 0.078, 0.026, 32));
  earRingGeo.rotateZ(Math.PI / 2);
  const earCapGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.058, 0.03, 32));
  earCapGeo.rotateZ(Math.PI / 2);

  const leftEarRing = new THREE.Mesh(earRingGeo, titaniumMat);
  leftEarRing.position.set(-0.39, -0.01, 0);
  const leftEarCap = new THREE.Mesh(earCapGeo, obsidianTrimMat);
  leftEarCap.position.set(-0.392, -0.01, 0);

  const rightEarRing = new THREE.Mesh(earRingGeo, titaniumMat);
  rightEarRing.position.set(0.39, -0.01, 0);
  const rightEarCap = new THREE.Mesh(earCapGeo, obsidianTrimMat);
  rightEarCap.position.set(0.392, -0.01, 0);

  headPivot.add(leftEarRing, leftEarCap, rightEarRing, rightEarCap);

  const eyeSocketGeo = trackGeo(new THREE.SphereGeometry(0.062, 32, 24));
  const eyeDomeGeo = trackGeo(new THREE.SphereGeometry(0.057, 32, 24));
  const primaryGlintGeo = trackGeo(new THREE.SphereGeometry(0.014, 16, 14));
  const secondaryGlintGeo = trackGeo(new THREE.SphereGeometry(0.0065, 12, 10));

  const buildOpticalEye = (x: number, sideRotY: number, name: string) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.name = name;
    eyeGroup.position.set(x, 0.026, 0.312);
    eyeGroup.rotation.y = sideRotY;

    const socket = new THREE.Mesh(eyeSocketGeo, obsidianTrimMat);
    socket.scale.set(0.84, 1.18, 0.32);

    const lens = new THREE.Mesh(eyeDomeGeo, eyeLensMat);
    lens.scale.set(0.79, 1.13, 0.36);
    lens.position.z = 0.004;

    const pupilGroup = new THREE.Group();
    pupilGroup.name = `${name}Pupil`;
    pupilGroup.position.set(0, 0, 0.022);

    const glintMain = new THREE.Mesh(primaryGlintGeo, eyeGlintMat);
    glintMain.position.set(-0.017, 0.022, 0.004);
    glintMain.scale.set(0.95, 1.05, 0.4);

    const glintSub = new THREE.Mesh(secondaryGlintGeo, eyeGlintMat);
    glintSub.position.set(0.014, -0.022, 0.002);
    glintSub.scale.set(1.0, 1.0, 0.4);

    pupilGroup.add(glintMain, glintSub);
    eyeGroup.add(socket, lens, pupilGroup);
    return { eyeGroup, pupilGroup };
  };

  const leftEyeBuilt = buildOpticalEye(-0.145, -0.22, 'LeftOpticalEye');
  const rightEyeBuilt = buildOpticalEye(0.145, 0.22, 'RightOpticalEye');
  headPivot.add(leftEyeBuilt.eyeGroup, rightEyeBuilt.eyeGroup);

  const browCurveL = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.04, 0, 0),
    new THREE.Vector3(0, 0.012, 0.004),
    new THREE.Vector3(0.04, 0, 0)
  );
  const browGeo = trackGeo(new THREE.TubeGeometry(browCurveL, 16, 0.0036, 8, false));

  const browLeft = new THREE.Mesh(browGeo, browMat);
  browLeft.position.set(-0.145, 0.114, 0.301);
  browLeft.rotation.y = -0.22;

  const browRight = new THREE.Mesh(browGeo, browMat);
  browRight.position.set(0.145, 0.114, 0.301);
  browRight.rotation.y = 0.22;

  headPivot.add(browLeft, browRight);

  const mouthSpline = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.056, 0.008, -0.002),
    new THREE.Vector3(0, -0.014, 0.006),
    new THREE.Vector3(0.056, 0.008, -0.002)
  );
  const mouthCurveGeo = trackGeo(new THREE.TubeGeometry(mouthSpline, 24, 0.0068, 10, false));
  const mouthCurve = new THREE.Mesh(mouthCurveGeo, mouthMat);
  mouthCurve.position.set(0, -0.072, 0.338);
  headPivot.add(mouthCurve);

  const mouthApertureGeo = trackGeo(new THREE.SphereGeometry(0.036, 24, 18));
  const mouthAperture = new THREE.Mesh(mouthApertureGeo, mouthMat);
  mouthAperture.position.set(0, -0.076, 0.337);
  mouthAperture.scale.set(1.1, 0.05, 0.26);
  mouthAperture.visible = false;
  headPivot.add(mouthAperture);

  enableShadows(headPivot, true, true);

  // ============================================================================
  // 5. ARTICULATED SHOULDERS -> ELBOWS -> WRISTS -> COHERENT SCULPTED HANDS
  // ============================================================================
  const shoulderJointGeo = trackGeo(new THREE.SphereGeometry(0.068, 24, 20));
  const shoulderCollarGeo = trackGeo(new THREE.TorusGeometry(0.068, 0.006, 10, 28));
  shoulderCollarGeo.rotateY(Math.PI / 2);

  const upperArmPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.062, -0.015),
    new THREE.Vector2(0.066, -0.08),
    new THREE.Vector2(0.058, -0.17),
    new THREE.Vector2(0.0, -0.195),
  ];
  const upperArmGeo = trackGeo(new THREE.LatheGeometry(upperArmPoints, 28));
  upperArmGeo.computeVertexNormals();

  const elbowRingGeo = trackGeo(new THREE.TorusGeometry(0.056, 0.0055, 10, 28));
  elbowRingGeo.rotateX(Math.PI / 2);

  const forearmPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, -0.015),
    new THREE.Vector2(0.058, -0.08),
    new THREE.Vector2(0.046, -0.175),
    new THREE.Vector2(0.0, -0.185),
  ];
  const forearmGeo = trackGeo(new THREE.LatheGeometry(forearmPoints, 28));
  forearmGeo.computeVertexNormals();

  const wristBallGeo = trackGeo(new THREE.SphereGeometry(0.036, 18, 14));
  const wristRingGeo = trackGeo(new THREE.TorusGeometry(0.044, 0.0046, 10, 24));
  wristRingGeo.rotateX(Math.PI / 2);

  // Coherent sculpted palm + tapered ergonomic fingers + opposable thumb connected solidly at wrist
  const palmGeo = trackGeo(new THREE.SphereGeometry(0.045, 22, 18));
  const fingerContourGeo = trackGeo(new THREE.CapsuleGeometry(0.022, 0.036, 8, 14));
  const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.03, 6, 12));

  const createArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = side < 0 ? 'LeftShoulderPivot' : 'RightShoulderPivot';
    shoulderPivot.position.set(side * 0.285, 0.825, 0.01);

    const joint = new THREE.Mesh(shoulderJointGeo, ceramicMat);
    const collar = new THREE.Mesh(shoulderCollarGeo, titaniumMat);
    collar.position.x = side * -0.01;
    shoulderPivot.add(joint, collar);

    const upperArm = new THREE.Mesh(upperArmGeo, ceramicMat);
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.name = side < 0 ? 'LeftElbowPivot' : 'RightElbowPivot';
    elbowPivot.position.set(0, -0.19, 0);
    shoulderPivot.add(elbowPivot);

    const elbowRing = new THREE.Mesh(elbowRingGeo, titaniumMat);
    const forearm = new THREE.Mesh(forearmGeo, ceramicMat);
    elbowPivot.add(elbowRing, forearm);

    // True articulated wrist pivot connected flush at forearm tip
    const wristPivot = new THREE.Group();
    wristPivot.name = side < 0 ? 'LeftWristPivot' : 'RightWristPivot';
    wristPivot.position.set(0, -0.182, 0.003);
    elbowPivot.add(wristPivot);

    const wristBall = new THREE.Mesh(wristBallGeo, obsidianTrimMat);
    const wristRing = new THREE.Mesh(wristRingGeo, titaniumMat);
    wristRing.position.y = 0.006;

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.034, 0.004);

    // Anatomical palm shell
    const palm = new THREE.Mesh(palmGeo, ceramicMat);
    palm.scale.set(0.64, 0.96, 0.92);

    // Unified contoured finger tip extension seamlessly overlapping palm
    const fingers = new THREE.Mesh(fingerContourGeo, ceramicMat);
    fingers.position.set(0, -0.034, 0.004);
    fingers.scale.set(0.66, 0.95, 1.32);

    // Opposable thumb on forward-inner side of palm
    const thumb = new THREE.Mesh(thumbGeo, ceramicMat);
    thumb.position.set(side * -0.01, -0.004, 0.038);
    thumb.rotation.x = -0.42;
    thumb.rotation.z = side * 0.28;

    handGroup.add(palm, fingers, thumb);
    wristPivot.add(wristBall, wristRing, handGroup);

    // Relaxed neutral starting pose
    shoulderPivot.rotation.z = side * -0.16;
    elbowPivot.rotation.x = -0.16;

    enableShadows(shoulderPivot, true, true);
    return { shoulderPivot, elbowPivot, wristPivot };
  };

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  torsoGroup.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  const setTheme = (theme: Theme) => {
    if (theme === 'dark') {
      ceramicMat.color.set('#E9ECF2');
      ceramicMat.envMapIntensity = 0.78;
      titaniumMat.color.set('#8E97A4');
    } else {
      ceramicMat.color.set('#F7F8FB');
      ceramicMat.envMapIntensity = 0.85;
      titaniumMat.color.set('#7F8793');
    }
  };

  const dispose = () => {
    for (const g of geometriesToDispose) g.dispose();
    for (const m of materialsToDispose) m.dispose();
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
    browLeft,
    browRight,
    mouthCurve,
    mouthAperture,
    collarIndicatorMat,
    leftShoulderPivot: leftArm.shoulderPivot,
    leftElbowPivot: leftArm.elbowPivot,
    leftWristPivot: leftArm.wristPivot,
    rightShoulderPivot: rightArm.shoulderPivot,
    rightElbowPivot: rightArm.elbowPivot,
    rightWristPivot: rightArm.wristPivot,
    leftLegPivot,
    rightLegPivot,
    ceramicMat,
    titaniumMat,
    dispose,
    setTheme,
  };
}
