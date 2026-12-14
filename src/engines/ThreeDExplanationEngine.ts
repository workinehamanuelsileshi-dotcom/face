import * as THREE from 'three';
import {
  ExplainerSubjectDomain,
  PresentationPayload,
  SpatialComponentSpec,
  SpatialSelectionInfo,
  SpatialTemplateId,
} from '../types';
import { SharedPbrPalette, SPATIAL_PALETTE } from './InteractiveGeometryEngine';

interface AnimatedPartCallback {
  (elapsed: number, reducedMotion: boolean, simParams: Record<string, number>): void;
}

interface SubPartEntry {
  id: string;
  partKey: string;
  label: string;
  subtitle: string;
  detail: string;
  group: THREE.Object3D;
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: number;
  baseOpacity: number;
  collider: THREE.Mesh;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

/**
 * Builds interactive, multi-part 3D domain simulations and domain assemblies
 * directly mapped to validated SpatialSceneBlueprint components and simulation
 * parameters. Zero per-frame allocations in tick animations.
 */
export class ThreeDExplanationEngine {
  readonly group = new THREE.Group();
  readonly interactiveMeshes: THREE.Object3D[] = [];

  private shared: SharedPbrPalette;
  private modelGroup = new THREE.Group();
  private pedestalGroup = new THREE.Group();
  private parts: SubPartEntry[] = [];
  private dynamicGeometries: THREE.BufferGeometry[] = [];
  private dynamicMaterials: THREE.Material[] = [];
  private animators: AnimatedPartCallback[] = [];

  private currentSignature = '';
  private currentDomain: ExplainerSubjectDomain = 'general';
  private currentTemplate: SpatialTemplateId = 'concept_cluster';
  private reveal = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private currentYaw = 0;
  private currentPitch = 0;
  private explodeFactor = 0;
  private wasExploding = false;
  private tmpPhaseAngle = 0;

  constructor(shared: SharedPbrPalette) {
    this.shared = shared;
    this.group.name = 'SubjectExplainerModel3D';
    this.group.visible = false;

    this.buildPedestal();
    this.group.add(this.pedestalGroup, this.modelGroup);
  }

  static detectDomain(presentation: PresentationPayload | null): ExplainerSubjectDomain {
    if (!presentation) return 'general';
    if (presentation.spatialScene?.domain) {
      return presentation.spatialScene.domain;
    }

    const corpus = [
      presentation.title,
      presentation.topic,
      presentation.summary,
      ...presentation.cards.map((c) => `${c.title} ${c.summary}`),
    ]
      .join(' ')
      .toLowerCase();

    if (
      /\b(gravity|orbit|force|velocity|momentum|quantum|relativity|thermodynamics|entropy|electromagnet|pendulum|wave|photon|energy|kinetic|newton|physics|trajectory|acceleration)\b/.test(
        corpus
      )
    ) {
      return 'physics';
    }
    if (
      /\b(calculus|derivative|integral|matrix|eigen|vector|fourier|geometry|algebra|probability|distribution|topology|function|equation|math|theorem|sine|cosine|manifold|gradient)\b/.test(
        corpus
      )
    ) {
      return 'math';
    }
    if (
      /\b(dna|rna|protein|cell|neuron|synapse|molecule|atom|chemical|reaction|enzyme|photosynthesis|mitochondria|biology|genome|immune|cardiac|brain)\b/.test(
        corpus
      )
    ) {
      return 'biology';
    }
    if (
      /\b(electric vehicle|ev\b|battery|inverter|architecture|microservice|kubernetes|neural network|transformer|database|api|cloud|compiler|cpu|gpu|encryption|blockchain|algorithm|software|protocol|gateway|network|inference|stack|system|server)\b/.test(
        corpus
      )
    ) {
      return 'technology';
    }
    if (
      /\b(market|revenue|supply|demand|valuation|competitor|business|economics|inflation|pricing|margin|growth|portfolio|gdp|enterprise|strategy|startup)\b/.test(
        corpus
      )
    ) {
      return 'business';
    }
    if (
      /\b(history|timeline|century|research|study|policy|climate|discovery|evidence|report|news)\b/.test(
        corpus
      )
    ) {
      return 'research';
    }
    return 'general';
  }

  static resolveTemplate(
    presentation: PresentationPayload,
    domain: ExplainerSubjectDomain
  ): SpatialTemplateId {
    if (presentation.spatialScene?.templateId) {
      return presentation.spatialScene.templateId;
    }
    const corpus = `${presentation.title} ${presentation.topic} ${presentation.summary}`.toLowerCase();
    if (/\b(electric vehicle|electric car|ev powertrain|regenerative braking|battery pack|inverter|traction motor)\b/.test(corpus)) {
      return 'electric_vehicle';
    }
    if (/\b(pendulum|oscillation|harmonic oscillator)\b/.test(corpus)) {
      return 'pendulum_mechanics';
    }
    if (/\b(wave interference|wavelength|frequency|acoustics|optics)\b/.test(corpus)) {
      return 'wave_interference';
    }
    if (domain === 'physics') return 'solar_system_gravity';
    if (domain === 'math') return 'harmonic_surface';
    if (domain === 'technology') return 'neural_pipeline';
    if (domain === 'biology') return 'molecular_helix';
    if (domain === 'business') return 'strategy_equilibrium';
    if (presentation.timeline && presentation.timeline.length > 0) return 'timeline_chain';
    return 'concept_cluster';
  }

  getDomain(): ExplainerSubjectDomain {
    return this.currentDomain;
  }

  getTemplate(): SpatialTemplateId {
    return this.currentTemplate;
  }

  rotateBy(deltaYaw: number, deltaPitch = 0): void {
    this.targetYaw += deltaYaw;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + deltaPitch, -0.45, 0.45);
  }

  resetRotation(): void {
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  getPartWorldPosition(partId: string | null, out: THREE.Vector3): boolean {
    if (!this.group.visible) return false;
    const found = partId
      ? this.parts.find((p) => p.id === partId || p.partKey === partId)
      : this.parts[0];
    if (found && found.group.visible) {
      found.group.getWorldPosition(out);
      return true;
    }
    const firstVisible = this.parts.find((p) => p.group.visible);
    if (firstVisible) {
      firstVisible.group.getWorldPosition(out);
      return true;
    }
    this.modelGroup.getWorldPosition(out);
    return true;
  }

  getSelections(): SpatialSelectionInfo[] {
    return this.parts
      .filter((p) => p.group.visible)
      .map((p) => ({
        id: p.id,
        kind: 'explainer_part',
        label: p.label,
        subtitle: p.subtitle,
        detail: p.detail,
        parentObjectId: 'explainer_model',
      }));
  }

  private buildPedestal(): void {
    const baseGeo = new THREE.CylinderGeometry(0.26, 0.29, 0.026, 40);
    this.dynamicGeometries.push(baseGeo);
    const base = new THREE.Mesh(baseGeo, this.shared.graphiteMat);
    base.position.y = 0.013;
    base.receiveShadow = true;

    const ringGeo = new THREE.TorusGeometry(0.275, 0.005, 10, 48);
    ringGeo.rotateX(Math.PI / 2);
    this.dynamicGeometries.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, this.shared.cyanAccentMat);
    ring.position.y = 0.028;

    this.pedestalGroup.add(base, ring);
  }

  private trackG<T extends THREE.BufferGeometry>(g: T): T {
    this.dynamicGeometries.push(g);
    return g;
  }

  private trackM<T extends THREE.Material>(m: T): T {
    this.dynamicMaterials.push(m);
    return m;
  }

  private getSpec(
    specs: SpatialComponentSpec[] | undefined,
    preferredIds: string[],
    fallbackIdx: number
  ): Partial<SpatialComponentSpec> {
    if (!specs || specs.length === 0) return {};
    for (const pid of preferredIds) {
      const hit = specs.find((s) => s.id === pid || s.partKey === pid);
      if (hit) return hit;
    }
    return specs[fallbackIdx] || {};
  }

  private registerPart(params: {
    id: string;
    partKey?: string;
    label: string;
    subtitle: string;
    detail: string;
    mesh: THREE.Object3D;
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
    colliderRadius?: number;
    colliderSize?: [number, number, number];
    explodeOffset?: [number, number, number];
  }): void {
    const {
      id,
      partKey = id,
      label,
      subtitle,
      detail,
      mesh,
      mat,
      colliderRadius = 0.095,
      colliderSize,
      explodeOffset = [0, 0.08, 0],
    } = params;
    const colliderGeo = colliderSize
      ? this.trackG(new THREE.BoxGeometry(...colliderSize))
      : this.trackG(new THREE.SphereGeometry(colliderRadius, 10, 8));
    const colliderMat = this.trackM(new THREE.MeshBasicMaterial({ visible: false }));
    const collider = new THREE.Mesh(colliderGeo, colliderMat);

    const selection: SpatialSelectionInfo = {
      id,
      kind: 'explainer_part',
      label,
      subtitle,
      detail,
      parentObjectId: 'explainer_model',
    };
    collider.userData.spatialSelection = selection;
    collider.userData.rotatableObjectId = 'explainer_model';
    mesh.add(collider);

    this.interactiveMeshes.push(collider);
    this.parts.push({
      id,
      partKey,
      label,
      subtitle,
      detail,
      group: mesh,
      mat,
      baseEmissive: mat.emissiveIntensity ?? 0.2,
      baseOpacity: mat.opacity ?? 1,
      collider,
      basePos: mesh.position.clone(),
      explodeOffset: new THREE.Vector3(...explodeOffset),
    });
  }

  private clearModel(): void {
    while (this.modelGroup.children.length > 0) {
      this.modelGroup.remove(this.modelGroup.children[0]);
    }
    this.parts = [];
    this.animators = [];
    this.interactiveMeshes.length = 0;

    while (this.dynamicGeometries.length > 2) {
      this.dynamicGeometries.pop()?.dispose();
    }
    while (this.dynamicMaterials.length > 0) {
      this.dynamicMaterials.pop()?.dispose();
    }
  }

  private makePhysicalMat(hex: string, emissiveIntensity = 0.22): THREE.MeshPhysicalMaterial {
    return this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        emissive: new THREE.Color(hex),
        emissiveIntensity,
        metalness: 0.35,
        roughness: 0.22,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      })
    );
  }

  /**
   * Dedicated Interactive Electric Vehicle Powertrain Simulation:
   * Battery Pack -> Power Inverter -> Electric Traction Motor (spinning rotor) -> Reduction Gear & Wheels
   * with bidirectional forward throttle & regenerative braking energy pulses.
   */
  private buildElectricVehicleModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;

    // 1. Sleek Structural Chassis Frame
    const chassis = new THREE.Mesh(
      this.trackG(new THREE.BoxGeometry(0.48, 0.018, 0.22)),
      this.shared.graphiteMat
    );
    chassis.position.set(0, 0.12, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.modelGroup.add(chassis);

    // 2. High-Voltage Battery Pack (Left/Rear Bay)
    const batSpec = this.getSpec(specs, ['ev_battery'], 0);
    const batMat = this.makePhysicalMat(SPATIAL_PALETTE.electricBlue, 0.28);
    const batteryGroup = new THREE.Group();
    batteryGroup.position.set(-0.145, 0.165, 0);

    const batPack = new THREE.Mesh(
      this.trackG(new THREE.BoxGeometry(0.14, 0.056, 0.16)),
      batMat
    );
    batPack.castShadow = true;
    batteryGroup.add(batPack);

    const cellTrim = new THREE.Mesh(
      this.trackG(new THREE.BoxGeometry(0.115, 0.014, 0.13)),
      this.shared.cyanAccentMat
    );
    cellTrim.position.y = 0.032;
    batteryGroup.add(cellTrim);

    this.modelGroup.add(batteryGroup);
    this.registerPart({
      id: batSpec.id || 'ev_battery',
      partKey: 'ev_battery',
      label: batSpec.name || 'High-Voltage Battery Pack',
      subtitle: batSpec.role || 'Energy Storage',
      detail:
        batSpec.description ||
        'Lithium-ion cell pack supplying DC electrical energy and receiving regenerative charge.',
      mesh: batteryGroup,
      mat: batMat,
      colliderSize: [0.16, 0.09, 0.18],
      explodeOffset: [-0.09, 0.11, 0],
    });

    // 3. Power Inverter & Controller (Center Bay)
    const invSpec = this.getSpec(specs, ['ev_inverter'], 1);
    const invMat = this.makePhysicalMat(SPATIAL_PALETTE.cyan, 0.3);
    const inverterGroup = new THREE.Group();
    inverterGroup.position.set(-0.005, 0.175, 0);

    const invBody = new THREE.Mesh(
      this.trackG(new THREE.BoxGeometry(0.088, 0.048, 0.115)),
      invMat
    );
    invBody.castShadow = true;
    inverterGroup.add(invBody);

    const finGeo = this.trackG(new THREE.BoxGeometry(0.075, 0.014, 0.009));
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(finGeo, this.shared.titaniumMat);
      fin.position.set(0, 0.03, i * 0.02);
      inverterGroup.add(fin);
    }

    this.modelGroup.add(inverterGroup);
    this.registerPart({
      id: invSpec.id || 'ev_inverter',
      partKey: 'ev_inverter',
      label: invSpec.name || 'Power Inverter & Controller',
      subtitle: invSpec.role || 'DC-to-AC Conversion',
      detail:
        invSpec.description ||
        'Converts high-voltage DC into modulated three-phase AC to control motor torque and speed.',
      mesh: inverterGroup,
      mat: invMat,
      colliderSize: [0.11, 0.09, 0.13],
      explodeOffset: [0, 0.14, 0],
    });

    // 4. Electric Traction Motor + Spinning Rotor (Right/Front-Center Bay)
    const motSpec = this.getSpec(specs, ['ev_motor'], 2);
    const motMat = this.makePhysicalMat(SPATIAL_PALETTE.violet, 0.34);
    const motorGroup = new THREE.Group();
    motorGroup.position.set(0.115, 0.182, 0);

    const statorGeo = this.trackG(new THREE.CylinderGeometry(0.052, 0.052, 0.088, 22, 1, true));
    statorGeo.rotateX(Math.PI / 2);
    const stator = new THREE.Mesh(statorGeo, motMat);
    stator.castShadow = true;

    const coilRingGeo = this.trackG(new THREE.TorusGeometry(0.048, 0.007, 8, 24));
    const coilA = new THREE.Mesh(coilRingGeo, this.shared.amberAccentMat);
    coilA.position.z = 0.032;
    const coilB = new THREE.Mesh(coilRingGeo, this.shared.amberAccentMat);
    coilB.position.z = -0.032;

    const rotorSpinGroup = new THREE.Group();
    const rotorCoreGeo = this.trackG(new THREE.CylinderGeometry(0.028, 0.028, 0.105, 16));
    rotorCoreGeo.rotateX(Math.PI / 2);
    const rotorCore = new THREE.Mesh(rotorCoreGeo, this.shared.titaniumMat);
    const vaneGeo = this.trackG(new THREE.BoxGeometry(0.048, 0.008, 0.068));
    const vane1 = new THREE.Mesh(vaneGeo, this.shared.cyanAccentMat);
    const vane2 = new THREE.Mesh(vaneGeo, this.shared.cyanAccentMat);
    vane2.rotation.z = Math.PI / 2;
    rotorSpinGroup.add(rotorCore, vane1, vane2);

    motorGroup.add(stator, coilA, coilB, rotorSpinGroup);
    this.modelGroup.add(motorGroup);
    this.registerPart({
      id: motSpec.id || 'ev_motor',
      partKey: 'ev_motor',
      label: motSpec.name || 'Electric Traction Motor',
      subtitle: motSpec.role || 'Electromechanical Drive',
      detail:
        motSpec.description ||
        'Rotating electromagnetic field spins the rotor for instant torque or harvests braking energy.',
      mesh: motorGroup,
      mat: motMat,
      colliderRadius: 0.085,
      explodeOffset: [0.06, 0.13, 0],
    });

    // 5. Reduction Gear & Wheels Drivetrain
    const drvSpec = this.getSpec(specs, ['ev_drivetrain'], 3);
    const drvMat = this.makePhysicalMat(SPATIAL_PALETTE.teal, 0.28);
    const drivetrainGroup = new THREE.Group();
    drivetrainGroup.position.set(0.185, 0.155, 0);

    const axleGeo = this.trackG(new THREE.CylinderGeometry(0.009, 0.009, 0.27, 12));
    axleGeo.rotateX(Math.PI / 2);
    const axle = new THREE.Mesh(axleGeo, this.shared.titaniumMat);

    const gearMesh = new THREE.Mesh(
      this.trackG(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16)),
      drvMat
    );
    gearMesh.rotation.x = Math.PI / 2;

    const wheelPair = new THREE.Group();
    const tireGeo = this.trackG(new THREE.TorusGeometry(0.056, 0.016, 12, 24));
    const hubGeo = this.trackG(new THREE.BoxGeometry(0.088, 0.012, 0.014));
    [-0.125, 0.125].forEach((wz) => {
      const tire = new THREE.Mesh(tireGeo, this.shared.graphiteMat);
      tire.position.z = wz;
      tire.castShadow = true;
      const spokeA = new THREE.Mesh(hubGeo, this.shared.cyanAccentMat);
      spokeA.position.z = wz;
      const spokeB = new THREE.Mesh(hubGeo, this.shared.cyanAccentMat);
      spokeB.position.z = wz;
      spokeB.rotation.z = Math.PI / 2;
      wheelPair.add(tire, spokeA, spokeB);
    });

    drivetrainGroup.add(axle, gearMesh, wheelPair);
    this.modelGroup.add(drivetrainGroup);
    this.registerPart({
      id: drvSpec.id || 'ev_drivetrain',
      partKey: 'ev_drivetrain',
      label: drvSpec.name || 'Reduction Gear & Wheels',
      subtitle: drvSpec.role || 'Mechanical Output',
      detail:
        drvSpec.description ||
        'Single-speed reduction gear delivers motor torque directly to the drive wheels.',
      mesh: drivetrainGroup,
      mat: drvMat,
      colliderSize: [0.14, 0.14, 0.3],
      explodeOffset: [0.11, 0.04, 0],
    });

    // 6. Power Bus Conduits + Live Bidirectional Energy Pulse Spheres
    const busGeo = this.trackG(new THREE.CylinderGeometry(0.005, 0.005, 0.33, 8));
    busGeo.rotateZ(Math.PI / 2);
    const busPipe = new THREE.Mesh(busGeo, this.shared.cyanAccentMat);
    busPipe.position.set(0.015, 0.215, 0);
    this.modelGroup.add(busPipe);

    const forwardPulses: THREE.Mesh[] = [];
    const regenPulses: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const fp = new THREE.Mesh(this.shared.pulseSphereGeo, this.shared.cyanAccentMat);
      const rp = new THREE.Mesh(this.shared.pulseSphereGeo, this.shared.tealAccentMat);
      rp.scale.setScalar(0.85);
      this.modelGroup.add(fp, rp);
      forwardPulses.push(fp);
      regenPulses.push(rp);
    }

    this.animators.push((elapsed, reduced, simParams) => {
      const throttle = Math.max(0, Math.min(100, simParams.throttle ?? 60)) / 100;
      const regen = Math.max(0, Math.min(100, simParams.regen ?? 20)) / 100;
      const netSpin = Math.max(0.08, throttle * 1.45 - regen * 0.45);

      if (!reduced) {
        this.tmpPhaseAngle += netSpin * 0.055;
        rotorSpinGroup.rotation.z = -this.tmpPhaseAngle * 2.2;
        wheelPair.rotation.z = -this.tmpPhaseAngle;
        gearMesh.rotation.y = this.tmpPhaseAngle * 1.5;
      }

      forwardPulses.forEach((fp, idx) => {
        if (throttle < 0.05) {
          fp.visible = false;
          return;
        }
        fp.visible = true;
        const speed = 0.25 + throttle * 0.95;
        const t = reduced ? (idx + 0.5) / 3 : (elapsed * speed + idx / 3) % 1;
        fp.position.set(-0.145 + t * 0.32, 0.215, 0.025);
        fp.scale.setScalar(0.65 + throttle * 0.6);
      });

      regenPulses.forEach((rp, idx) => {
        if (regen < 0.05) {
          rp.visible = false;
          return;
        }
        rp.visible = true;
        const speed = 0.2 + regen * 0.85;
        const t = reduced ? (idx + 0.5) / 3 : 1 - ((elapsed * speed + idx / 3) % 1);
        rp.position.set(-0.145 + t * 0.32, 0.215, -0.025);
        rp.scale.setScalar(0.6 + regen * 0.6);
      });
    });
  }

  /**
   * Pendulum & Harmonic Mechanics Simulation driven by live `gravity` and `amplitude`.
   */
  private buildPendulumMechanicsModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;

    const gantryMat = this.makePhysicalMat(SPATIAL_PALETTE.silver, 0.18);
    const gantry = new THREE.Group();
    gantry.position.set(0, 0.27, 0);
    const postL = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 10)), gantryMat);
    postL.position.set(-0.16, -0.02, 0);
    const postR = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 10)), gantryMat);
    postR.position.set(0.16, -0.02, 0);
    const crossBar = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.011, 0.011, 0.36, 12)), gantryMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 0.18, 0);
    gantry.add(postL, postR, crossBar);
    this.modelGroup.add(gantry);

    const s0 = this.getSpec(specs, [], 0);
    this.registerPart({
      id: s0.id || 'exp_pend_pivot',
      partKey: 'pivot',
      label: s0.name || presentation.cards[0]?.title || 'Rigid Frame & Pivot',
      subtitle: s0.role || 'Reference Support',
      detail: s0.description || presentation.cards[0]?.summary || 'Low-friction suspension point anchoring pendulum motion.',
      mesh: gantry,
      mat: gantryMat,
      colliderSize: [0.36, 0.44, 0.1],
      explodeOffset: [0, 0.06, -0.08],
    });

    const armGroup = new THREE.Group();
    armGroup.position.set(0, 0.45, 0);

    const rodMat = this.makePhysicalMat(SPATIAL_PALETTE.cyan, 0.3);
    const rod = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.006, 0.006, 0.29, 10)), rodMat);
    rod.position.y = -0.145;
    armGroup.add(rod);

    const s1 = this.getSpec(specs, [], 1);
    this.registerPart({
      id: s1.id || 'exp_pend_rod',
      partKey: 'rod',
      label: s1.name || presentation.cards[1]?.title || 'Pendulum Length Arm',
      subtitle: s1.role || 'Restoring Torque',
      detail: s1.description || presentation.cards[1]?.summary || 'Period scales with sqrt(L / g) regardless of bob mass.',
      mesh: rod,
      mat: rodMat,
      colliderSize: [0.06, 0.3, 0.06],
      explodeOffset: [0, 0.08, 0.06],
    });

    const bobMat = this.makePhysicalMat(SPATIAL_PALETTE.electricBlue, 0.38);
    const bob = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.056, 24, 18)), bobMat);
    bob.position.y = -0.3;
    bob.castShadow = true;
    armGroup.add(bob);

    const s2 = this.getSpec(specs, [], 2);
    this.registerPart({
      id: s2.id || 'exp_pend_bob',
      partKey: 'bob',
      label: s2.name || presentation.cards[2]?.title || 'Oscillating Mass Bob',
      subtitle: s2.role || 'Kinetic / Potential Exchange',
      detail: s2.description || presentation.cards[2]?.summary || 'Exchanges gravitational potential energy at extremes for kinetic energy at center.',
      mesh: bob,
      mat: bobMat,
      colliderRadius: 0.08,
      explodeOffset: [0, -0.06, 0.09],
    });

    this.modelGroup.add(armGroup);

    this.animators.push((elapsed, reduced, simParams) => {
      const g = Math.max(2, Math.min(20, simParams.gravity ?? 9.8));
      const ampDeg = Math.max(10, Math.min(65, simParams.amplitude ?? 35));
      const ampRad = (ampDeg * Math.PI) / 180;
      const omega = Math.sqrt(g / 3.2);
      armGroup.rotation.z = reduced ? ampRad * 0.45 : Math.sin(elapsed * omega) * ampRad;
    });
  }

  private buildPhysicsModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;
    const s0 = this.getSpec(specs, [], 0);
    const s1 = this.getSpec(specs, [], 1);
    const s2 = this.getSpec(specs, [], 2);

    const coreMat = this.makePhysicalMat(SPATIAL_PALETTE.electricBlue, 0.34);
    const core = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.088, 28, 22)), coreMat);
    core.position.set(0, 0.29, 0);
    core.castShadow = true;
    this.modelGroup.add(core);
    this.registerPart({
      id: s0.id || 'exp_phys_core',
      partKey: s0.partKey || 'core',
      label: s0.name || presentation.cards[0]?.title || 'Central Mass & Source',
      subtitle: s0.role || 'Physics Core',
      detail: s0.description || presentation.cards[0]?.summary || 'Primary body or energy origin governing the system dynamics.',
      mesh: core,
      mat: coreMat,
      colliderRadius: 0.12,
      explodeOffset: [0, 0.12, 0],
    });

    const orbitPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      orbitPts.push(new THREE.Vector3(Math.cos(a) * 0.23, 0, Math.sin(a) * 0.16));
    }
    const orbitCurve = new THREE.CatmullRomCurve3(orbitPts, true);
    const orbitMat = this.makePhysicalMat(SPATIAL_PALETTE.cyanBright, 0.28);
    const orbitMesh = new THREE.Mesh(
      this.trackG(new THREE.TubeGeometry(orbitCurve, 48, 0.0055, 8, true)),
      orbitMat
    );
    orbitMesh.position.set(0, 0.29, 0);
    orbitMesh.rotation.z = 0.26;
    orbitMesh.rotation.x = 0.18;
    this.modelGroup.add(orbitMesh);
    this.registerPart({
      id: s1.id || 'exp_phys_orbit',
      partKey: s1.partKey || 'orbit',
      label: s1.name || presentation.cards[1]?.title || 'Trajectory Path',
      subtitle: s1.role || 'Equilibrium Orbit',
      detail: s1.description || presentation.cards[1]?.summary || 'Path shaped by competing centripetal pull and tangential momentum.',
      mesh: orbitMesh,
      mat: orbitMat,
      colliderRadius: 0.14,
      explodeOffset: [0, 0.04, 0],
    });

    const satMat = this.makePhysicalMat(SPATIAL_PALETTE.violet, 0.36);
    const satGroup = new THREE.Group();
    const satMesh = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.042, 20, 16)), satMat);
    satMesh.castShadow = true;
    satGroup.add(satMesh);

    const arrowMat = this.makePhysicalMat(SPATIAL_PALETTE.amber, 0.42);
    const arrowGroup = new THREE.Group();
    const shaft = new THREE.Mesh(
      this.trackG(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 10)),
      arrowMat
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.055;
    const tip = new THREE.Mesh(this.trackG(new THREE.ConeGeometry(0.018, 0.036, 12)), arrowMat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.x = 0.115;
    arrowGroup.add(shaft, tip);
    satGroup.add(arrowGroup);

    orbitMesh.add(satGroup);
    this.registerPart({
      id: s2.id || 'exp_phys_vector',
      partKey: s2.partKey || 'vector',
      label: s2.name || presentation.cards[2]?.title || 'Force & Velocity Vector',
      subtitle: s2.role || 'Dynamic Body',
      detail: s2.description || presentation.cards[2]?.summary || 'Instantaneous tangent velocity paired with inward restoring force.',
      mesh: satGroup,
      mat: satMat,
      colliderRadius: 0.1,
      explodeOffset: [0.1, 0.06, 0],
    });

    this.animators.push((elapsed, reduced, simParams) => {
      const gravity = Math.max(0.4, Math.min(2.5, simParams.gravity ?? 1.0));
      const timeScale = Math.max(0.2, Math.min(2.5, simParams.timeScale ?? 1.0));
      const orbitScale = THREE.MathUtils.clamp(1.12 - (gravity - 1.0) * 0.18, 0.7, 1.35);
      orbitMesh.scale.setScalar(orbitScale);
      core.scale.setScalar(0.86 + gravity * 0.16);

      if (reduced) {
        satGroup.position.set(0.23, 0, 0);
        return;
      }
      const speed = 1.15 * timeScale * Math.sqrt(gravity);
      const a = elapsed * speed;
      satGroup.position.set(Math.cos(a) * 0.23, 0, Math.sin(a) * 0.16);
      satGroup.rotation.y = -a + Math.PI / 2;
    });
  }

  private buildMathModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;
    const s0 = this.getSpec(specs, [], 0);
    const s1 = this.getSpec(specs, [], 1);
    const s2 = this.getSpec(specs, [], 2);

    const axisGroup = new THREE.Group();
    axisGroup.position.set(0, 0.26, 0);
    const axisMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: SPATIAL_PALETTE.silver,
        emissive: SPATIAL_PALETTE.silver,
        emissiveIntensity: 0.15,
        metalness: 0.8,
        roughness: 0.25,
      })
    );
    const barX = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 8)), axisMat);
    barX.rotation.z = Math.PI / 2;
    const barY = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.004, 0.004, 0.34, 8)), axisMat);
    const barZ = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 8)), axisMat);
    barZ.rotation.x = Math.PI / 2;
    axisGroup.add(barX, barY, barZ);
    this.modelGroup.add(axisGroup);
    this.registerPart({
      id: s0.id || 'exp_math_axes',
      partKey: 'axes',
      label: s0.name || presentation.cards[0]?.title || '3D Coordinate Space',
      subtitle: s0.role || 'X · Y · Z Reference Frame',
      detail: s0.description || presentation.cards[0]?.summary || 'Three-dimensional basis showing independent variables and output amplitude.',
      mesh: axisGroup,
      mat: axisMat,
      colliderRadius: 0.11,
      explodeOffset: [0, -0.05, 0],
    });

    const surfGeo = this.trackG(new THREE.PlaneGeometry(0.38, 0.38, 18, 18));
    surfGeo.rotateX(-Math.PI / 2);
    const surfMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: SPATIAL_PALETTE.cyan,
        emissive: SPATIAL_PALETTE.electricBlue,
        emissiveIntensity: 0.24,
        metalness: 0.2,
        roughness: 0.24,
        wireframe: true,
        transparent: true,
        opacity: 0.9,
      })
    );
    const surfMesh = new THREE.Mesh(surfGeo, surfMat);
    surfMesh.position.set(0, 0.26, 0);
    this.modelGroup.add(surfMesh);
    this.registerPart({
      id: s1.id || 'exp_math_manifold',
      partKey: 'manifold',
      label: s1.name || presentation.cards[1]?.title || 'Parametric Wave Surface',
      subtitle: s1.role || 'Continuous Manifold',
      detail: s1.description || presentation.cards[1]?.summary || 'Visualizes how multi-variable amplitude and curvature evolve across the domain.',
      mesh: surfMesh,
      mat: surfMat,
      colliderSize: [0.38, 0.16, 0.38],
      explodeOffset: [0, 0.09, 0],
    });

    const markerMat = this.makePhysicalMat(SPATIAL_PALETTE.violet, 0.45);
    const marker = new THREE.Mesh(this.trackG(new THREE.OctahedronGeometry(0.042, 0)), markerMat);
    marker.position.set(0.07, 0.36, 0.04);
    this.modelGroup.add(marker);
    this.registerPart({
      id: s2.id || 'exp_math_probe',
      partKey: 'probe',
      label: s2.name || presentation.cards[2]?.title || 'Critical Point & Gradient Probe',
      subtitle: s2.role || 'Local Extrema',
      detail: s2.description || presentation.cards[2]?.summary || 'Tracks local slope, inflection, or optimization convergence point.',
      mesh: marker,
      mat: markerMat,
      colliderRadius: 0.08,
      explodeOffset: [0.06, 0.14, 0],
    });

    const posAttr = surfGeo.attributes.position;
    this.animators.push((elapsed, reduced, simParams) => {
      const freq = Math.max(0.5, Math.min(4.0, simParams.frequency ?? 1.5));
      const amp = Math.max(0.3, Math.min(2.0, simParams.amplitude ?? 1.0));
      const t = reduced ? 0.5 : elapsed * (0.85 * freq);
      const spatialFreq = 7.5 * freq;
      const heightAmp = 0.058 * amp;

      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        const y = Math.sin(x * spatialFreq + t) * Math.cos(z * spatialFreq - t * 0.7) * heightAmp;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
      if (!reduced) {
        marker.rotation.y = elapsed * 0.85;
        marker.position.y =
          0.27 +
          Math.sin(marker.position.x * spatialFreq + t) *
            Math.cos(marker.position.z * spatialFreq - t * 0.7) *
            heightAmp +
          0.045;
      }
    });
  }

  private buildTechnologyModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;
    const cards = presentation.cards;
    const layersCount = Math.min(5, Math.max(3, specs?.length || cards.length));
    const layerColors = [
      SPATIAL_PALETTE.electricBlue,
      SPATIAL_PALETTE.cyan,
      SPATIAL_PALETTE.teal,
      SPATIAL_PALETTE.violet,
      SPATIAL_PALETTE.amber,
    ];
    const defaultLabels = ['Interface Layer', 'Orchestration Engine', 'Processing Core', 'Storage Tier', 'Telemetry'];

    const slabGeo = this.trackG(new THREE.BoxGeometry(0.32, 0.026, 0.22));
    const stackYStart = 0.13;
    const stepY = 0.092;

    for (let i = 0; i < layersCount; i++) {
      const spec = specs?.[i];
      const card = cards[i];
      const mat = this.makePhysicalMat(layerColors[i % layerColors.length], 0.24);
      const slab = new THREE.Mesh(slabGeo, mat);
      slab.position.set(0, stackYStart + i * stepY, 0);
      slab.castShadow = true;
      slab.receiveShadow = true;

      const rail = new THREE.Mesh(
        this.trackG(new THREE.BoxGeometry(0.33, 0.008, 0.012)),
        this.shared.titaniumMat
      );
      rail.position.set(0, 0, 0.112);
      slab.add(rail);

      this.modelGroup.add(slab);
      this.registerPart({
        id: spec?.id || card?.id || `exp_tech_layer_${i}`,
        partKey: spec?.partKey || `layer_${i}`,
        label: spec?.name || card?.title || defaultLabels[i],
        subtitle: spec?.role || `System Layer ${i + 1}`,
        detail: spec?.description || card?.summary || `Active system tier handling layer ${i + 1} processing and routing.`,
        mesh: slab,
        mat,
        colliderSize: [0.34, 0.065, 0.24],
        explodeOffset: [i % 2 === 0 ? -0.07 : 0.07, i * 0.045, 0],
      });
    }

    const pipeMat = this.shared.cyanAccentMat;
    const topY = stackYStart + (layersCount - 1) * stepY;
    const busHeight = Math.max(0.12, topY - stackYStart);
    const busGeo = this.trackG(new THREE.CylinderGeometry(0.006, 0.006, busHeight, 10));

    const leftBus = new THREE.Mesh(busGeo, pipeMat);
    leftBus.position.set(-0.1, stackYStart + busHeight / 2, 0.04);
    const rightBus = new THREE.Mesh(busGeo, pipeMat);
    rightBus.position.set(0.1, stackYStart + busHeight / 2, -0.04);

    const packet1 = new THREE.Mesh(this.shared.pulseSphereGeo, this.shared.cyanAccentMat);
    const packet2 = new THREE.Mesh(this.shared.pulseSphereGeo, this.shared.violetAccentMat);
    this.modelGroup.add(leftBus, rightBus, packet1, packet2);

    this.animators.push((elapsed, reduced, simParams) => {
      const throughput = Math.max(0.4, Math.min(2.4, simParams.throughput ?? 1.0));
      if (reduced) {
        packet1.position.set(-0.1, stackYStart + busHeight * 0.5, 0.04);
        packet2.position.set(0.1, stackYStart + busHeight * 0.5, -0.04);
        return;
      }
      const p1 = (elapsed * 0.55 * throughput) % 1;
      const p2 = 1 - ((elapsed * 0.45 * throughput + 0.35) % 1);
      packet1.position.set(-0.1, stackYStart + p1 * busHeight, 0.04);
      packet2.position.set(0.1, stackYStart + p2 * busHeight, -0.04);
    });
  }

  private buildBiologyModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;
    const s0 = this.getSpec(specs, [], 0);
    const s1 = this.getSpec(specs, [], 1);
    const s2 = this.getSpec(specs, [], 2);

    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    const steps = 28;
    const height = 0.44;
    const radius = 0.11;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 2.6;
      const y = 0.09 + t * height;
      ptsA.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
      ptsB.push(new THREE.Vector3(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius));
    }

    const strandMatA = this.makePhysicalMat(SPATIAL_PALETTE.cyan, 0.3);
    const strandMatB = this.makePhysicalMat(SPATIAL_PALETTE.electricBlue, 0.3);
    const meshA = new THREE.Mesh(
      this.trackG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 36, 0.012, 8, false)),
      strandMatA
    );
    const meshB = new THREE.Mesh(
      this.trackG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 36, 0.012, 8, false)),
      strandMatB
    );
    this.modelGroup.add(meshA, meshB);

    this.registerPart({
      id: s0.id || 'exp_bio_strand_a',
      partKey: 'strand_a',
      label: s0.name || presentation.cards[0]?.title || 'Primary Molecular Strand',
      subtitle: s0.role || 'Helical Backbone A',
      detail: s0.description || presentation.cards[0]?.summary || 'Structural backbone carrying sequence and molecular geometry.',
      mesh: meshA,
      mat: strandMatA,
      colliderRadius: 0.12,
      explodeOffset: [-0.09, 0, 0],
    });
    this.registerPart({
      id: s1.id || 'exp_bio_strand_b',
      partKey: 'strand_b',
      label: s1.name || presentation.cards[1]?.title || 'Complementary Strand',
      subtitle: s1.role || 'Helical Backbone B',
      detail: s1.description || presentation.cards[1]?.summary || 'Paired structure stabilizing chemical bonds and information transfer.',
      mesh: meshB,
      mat: strandMatB,
      colliderRadius: 0.12,
      explodeOffset: [0.09, 0, 0],
    });

    const bridgeGroup = new THREE.Group();
    const bridgeMat = this.makePhysicalMat(SPATIAL_PALETTE.violet, 0.34);
    const rungGeo = this.trackG(new THREE.CylinderGeometry(0.006, 0.006, radius * 1.9, 8));
    rungGeo.rotateZ(Math.PI / 2);

    for (let i = 3; i < steps; i += 4) {
      const t = i / steps;
      const angle = t * Math.PI * 2.6;
      const rung = new THREE.Mesh(rungGeo, bridgeMat);
      rung.position.y = 0.09 + t * height;
      rung.rotation.y = -angle;
      bridgeGroup.add(rung);
    }
    this.modelGroup.add(bridgeGroup);
    this.registerPart({
      id: s2.id || 'exp_bio_bonds',
      partKey: 'bonds',
      label: s2.name || presentation.cards[2]?.title || 'Binding & Interaction Bridges',
      subtitle: s2.role || 'Molecular Links',
      detail: s2.description || presentation.cards[2]?.summary || 'Cross-linked bonds mediating biological reaction specificity.',
      mesh: bridgeGroup,
      mat: bridgeMat,
      colliderRadius: 0.14,
      explodeOffset: [0, 0.1, 0],
    });
  }

  private buildBusinessModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;
    const cards = presentation.cards;
    const cols = presentation.comparison?.columns || [
      specs?.[0]?.name || cards[0]?.title || 'Primary Driver',
      specs?.[1]?.name || cards[1]?.title || 'Counterweight / Market',
    ];

    const pillarGeo = this.trackG(new THREE.CylinderGeometry(0.055, 0.068, 0.28, 24));
    const matLeft = this.makePhysicalMat(SPATIAL_PALETTE.electricBlue, 0.28);
    const matRight = this.makePhysicalMat(SPATIAL_PALETTE.violet, 0.28);

    const pLeft = new THREE.Mesh(pillarGeo, matLeft);
    pLeft.position.set(-0.135, 0.18, 0);
    pLeft.castShadow = true;
    const pRight = new THREE.Mesh(pillarGeo, matRight);
    pRight.position.set(0.135, 0.22, 0);
    pRight.scale.y = 1.24;
    pRight.castShadow = true;

    const beamMat = this.makePhysicalMat(SPATIAL_PALETTE.cyanBright, 0.36);
    const beam = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.32, 0.016, 0.036)), beamMat);
    beam.position.set(0, 0.37, 0);

    const flowRingMat = this.makePhysicalMat(SPATIAL_PALETTE.teal, 0.3);
    const flowRing = new THREE.Mesh(
      this.trackG(new THREE.TorusGeometry(0.18, 0.006, 10, 40)),
      flowRingMat
    );
    flowRing.rotation.x = Math.PI / 2;
    flowRing.position.set(0, 0.09, 0);

    this.modelGroup.add(pLeft, pRight, beam, flowRing);

    const s0 = specs?.[0];
    const s1 = specs?.[1];
    const s2 = specs?.[2];

    this.registerPart({
      id: s0?.id || 'exp_biz_left',
      partKey: 'factor_a',
      label: cols[0].slice(0, 36),
      subtitle: s0?.role || 'Factor A',
      detail: s0?.description || cards[0]?.summary || 'First strategic or economic driver in the model.',
      mesh: pLeft,
      mat: matLeft,
      colliderSize: [0.14, 0.3, 0.14],
      explodeOffset: [-0.09, 0.04, 0],
    });
    this.registerPart({
      id: s1?.id || 'exp_biz_right',
      partKey: 'factor_b',
      label: (cols[1] || 'Factor B').slice(0, 36),
      subtitle: s1?.role || 'Factor B',
      detail: s1?.description || cards[1]?.summary || 'Comparative driver, market benchmark, or tradeoff.',
      mesh: pRight,
      mat: matRight,
      colliderSize: [0.14, 0.34, 0.14],
      explodeOffset: [0.09, 0.04, 0],
    });
    this.registerPart({
      id: s2?.id || 'exp_biz_beam',
      partKey: 'equilibrium',
      label: s2?.name || cards[2]?.title || 'Equilibrium Link',
      subtitle: s2?.role || 'Value Exchange',
      detail: s2?.description || cards[2]?.summary || 'Dynamic balance connecting both strategic factors.',
      mesh: beam,
      mat: beamMat,
      colliderSize: [0.34, 0.08, 0.09],
      explodeOffset: [0, 0.12, 0],
    });

    this.animators.push((elapsed, reduced) => {
      if (reduced) return;
      beam.rotation.z = Math.sin(elapsed * 1.1) * 0.08;
      flowRing.rotation.z = elapsed * 0.45;
    });
  }

  private buildResearchOrGeneralModel(presentation: PresentationPayload): void {
    const specs = presentation.spatialScene?.components;
    const cards = presentation.cards;
    const coreSpec = specs?.[0];

    const centerMat = this.makePhysicalMat(SPATIAL_PALETTE.electricBlue, 0.32);
    const centerCore = new THREE.Mesh(
      this.trackG(new THREE.IcosahedronGeometry(0.085, 0)),
      centerMat
    );
    centerCore.position.set(0, 0.28, 0);
    centerCore.castShadow = true;

    const ringMat = this.makePhysicalMat(SPATIAL_PALETTE.cyanBright, 0.32);
    const orbitRing = new THREE.Mesh(
      this.trackG(new THREE.TorusGeometry(0.185, 0.0055, 10, 48)),
      ringMat
    );
    orbitRing.position.set(0, 0.28, 0);
    orbitRing.rotation.x = Math.PI * 0.36;

    this.modelGroup.add(centerCore, orbitRing);

    this.registerPart({
      id: coreSpec?.id || 'exp_gen_core',
      partKey: 'core',
      label: coreSpec?.name || cards[0]?.title || presentation.topic || 'Core Thesis',
      subtitle: coreSpec?.role || 'Central Concept',
      detail: coreSpec?.description || cards[0]?.summary || presentation.summary,
      mesh: centerCore,
      mat: centerMat,
      colliderRadius: 0.11,
      explodeOffset: [0, 0.12, 0],
    });

    const nodeCount = Math.min(4, Math.max(2, (specs?.length || cards.length) - 1));
    const satColors = [SPATIAL_PALETTE.cyan, SPATIAL_PALETTE.violet, SPATIAL_PALETTE.teal, SPATIAL_PALETTE.amber];
    const satellites: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number }> = [];

    for (let i = 0; i < nodeCount; i++) {
      const spec = specs?.[i + 1];
      const card = cards[i + 1] || cards[0];
      const satMat = this.makePhysicalMat(satColors[i % satColors.length], 0.35);
      const sat = new THREE.Mesh(
        this.trackG(new THREE.OctahedronGeometry(0.042, 0)),
        satMat
      );
      const a = (i / nodeCount) * Math.PI * 2;
      const bx = Math.cos(a) * 0.185;
      const by = 0.28 + Math.sin(a) * 0.06;
      const bz = Math.sin(a) * 0.14;
      sat.position.set(bx, by, bz);
      this.modelGroup.add(sat);
      satellites.push({ mesh: sat, baseX: bx, baseY: by, baseZ: bz });

      this.registerPart({
        id: spec?.id || card?.id || `exp_gen_node_${i}`,
        partKey: spec?.partKey || `node_${i}`,
        label: spec?.name || card?.title || `Supporting Pillar ${i + 1}`,
        subtitle: spec?.role || card?.explanationKind?.toUpperCase() || 'INSIGHT',
        detail: spec?.description || card?.summary || 'Connected finding supporting the central topic.',
        mesh: sat,
        mat: satMat,
        colliderRadius: 0.085,
        explodeOffset: [bx * 0.55, 0.05, bz * 0.55],
      });
    }

    this.animators.push((elapsed, reduced) => {
      if (reduced) return;
      centerCore.rotation.y = elapsed * 0.45;
      orbitRing.rotation.z = elapsed * 0.25;
      satellites.forEach((entry, idx) => {
        const a = elapsed * 0.5 + (idx / satellites.length) * Math.PI * 2;
        entry.mesh.rotation.y = elapsed * 0.8;
        if (this.explodeFactor < 0.05) {
          entry.mesh.position.set(
            Math.cos(a) * 0.185,
            0.28 + Math.sin(a * 1.2) * 0.055,
            Math.sin(a) * 0.14
          );
        }
      });
    });
  }

  update(params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    presentation: PresentationPayload | null;
    selectedId: string | null;
    compareTargetId: string | null;
    hoveredId: string | null;
    activeStepIndex?: number;
    position: THREE.Vector3;
    reducedMotion: boolean;
    simulationParams?: Record<string, number>;
    exploded?: boolean;
    isolatedPartId?: string | null;
    hiddenObjectIds?: Set<string>;
  }): void {
    const {
      dt,
      elapsed,
      visible,
      presentation,
      selectedId,
      compareTargetId,
      hoveredId,
      activeStepIndex = -1,
      position,
      reducedMotion,
      simulationParams = {},
      exploded = false,
      isolatedPartId = null,
      hiddenObjectIds,
    } = params;

    const shouldShow = Boolean(visible && presentation && !hiddenObjectIds?.has('explainer_model'));
    this.reveal = THREE.MathUtils.damp(
      this.reveal,
      shouldShow ? 1 : 0,
      reducedMotion ? 20 : 6.0,
      dt
    );

    if (this.reveal < 0.02 || !presentation) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.group.position.copy(position);
    this.group.scale.setScalar(0.65 + 0.35 * this.reveal);

    const domain = ThreeDExplanationEngine.detectDomain(presentation);
    const templateId = ThreeDExplanationEngine.resolveTemplate(presentation, domain);
    const compSig =
      presentation.spatialScene?.components.map((c) => `${c.id}:${c.name}`).join(',') || '';
    const sig = `${presentation.id}|${domain}|${templateId}|${compSig}|${presentation.cards
      .map((c) => c.id)
      .join(',')}`;

    if (sig !== this.currentSignature) {
      this.currentSignature = sig;
      this.currentDomain = domain;
      this.currentTemplate = templateId;
      this.clearModel();

      if (templateId === 'electric_vehicle') {
        this.buildElectricVehicleModel(presentation);
      } else if (templateId === 'pendulum_mechanics') {
        this.buildPendulumMechanicsModel(presentation);
      } else if (templateId === 'solar_system_gravity' || domain === 'physics' && templateId !== 'wave_interference') {
        this.buildPhysicsModel(presentation);
      } else if (templateId === 'harmonic_surface' || templateId === 'wave_interference' || domain === 'math') {
        this.buildMathModel(presentation);
      } else if (templateId === 'neural_pipeline' || domain === 'technology') {
        this.buildTechnologyModel(presentation);
      } else if (templateId === 'molecular_helix' || domain === 'biology') {
        this.buildBiologyModel(presentation);
      } else if (templateId === 'strategy_equilibrium' || domain === 'business') {
        this.buildBusinessModel(presentation);
      } else {
        this.buildResearchOrGeneralModel(presentation);
      }
    }

    this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 9, dt);
    this.currentPitch = THREE.MathUtils.damp(this.currentPitch, this.targetPitch, 9, dt);
    this.modelGroup.rotation.y = this.currentYaw;
    this.modelGroup.rotation.x = this.currentPitch;

    this.explodeFactor = THREE.MathUtils.damp(
      this.explodeFactor,
      exploded ? 1 : 0,
      reducedMotion ? 20 : 8,
      dt
    );

    // Run domain-specific physical animations
    for (const anim of this.animators) {
      anim(elapsed, reducedMotion, simulationParams);
    }

    // Apply exploded offset, isolation, hidden parts & highlight state
    this.parts.forEach((p, idx) => {
      const isHidden = Boolean(hiddenObjectIds?.has(p.id));
      const isIsolatedOut = Boolean(isolatedPartId && isolatedPartId !== p.id && this.parts.some((x) => x.id === isolatedPartId));
      p.group.visible = !isHidden && !isIsolatedOut;

      if (this.currentTemplate !== 'pendulum_mechanics') {
        if (this.explodeFactor > 0.002) {
          p.group.position.set(
            p.basePos.x + p.explodeOffset.x * this.explodeFactor,
            p.basePos.y + p.explodeOffset.y * this.explodeFactor,
            p.basePos.z + p.explodeOffset.z * this.explodeFactor
          );
        } else if (this.wasExploding && !exploded) {
          p.group.position.copy(p.basePos);
        }
      }

      const isStepHighlighted =
        !selectedId &&
        activeStepIndex >= 0 &&
        this.parts.length > 0 &&
        idx === activeStepIndex % this.parts.length;
      const isSelected = selectedId === p.id || compareTargetId === p.id || isStepHighlighted;
      const isHovered = hoveredId === p.id;
      const targetEm = isSelected ? 0.78 : isHovered ? 0.56 : p.baseEmissive;
      p.mat.emissiveIntensity = THREE.MathUtils.damp(p.mat.emissiveIntensity, targetEm, 10, dt);
    });
    this.wasExploding = this.explodeFactor > 0.002 || exploded;
  }

  dispose(): void {
    this.clearModel();
    while (this.dynamicGeometries.length > 0) {
      this.dynamicGeometries.pop()?.dispose();
    }
    while (this.dynamicMaterials.length > 0) {
      this.dynamicMaterials.pop()?.dispose();
    }
  }
}
