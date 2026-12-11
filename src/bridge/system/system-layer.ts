import type { GlobeView } from "@orogen/v2/js/app/globe-view.js";
import * as THREE from "three";
import type { SectorVessel } from "@/model/astral/sector-vessels";
import { createRng } from "@/model/physical/astral-system/rng";
import type { BeltComposition, BeltDensity } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import type { SystemStructure } from "@/model/system/system-structures";
import type { SystemPick } from "../globe-stage";
import { createGasGiantMaterial } from "./gas-giant-material";
import {
  bodyRadiusEarth,
  bodySwatchColor,
  createGlowTexture,
  createRingTexture,
  gasGiantVariantFor,
  hasRings,
  isGiantBody,
  starColor
} from "./system-look";
import type { SystemModel } from "./system-model";
import {
  bodySceneRadius,
  framingDirection,
  framingDistance,
  moonNeighbourhoodRadius,
  orbitAngle,
  orbitPoint,
  orbitSceneRadius,
  SYSTEM_SCALE,
  starOffsetForAnchor,
  starSceneRadius,
  systemTierMix
} from "./system-scale";

export interface SystemToggles {
  orbits: boolean;
  labels: boolean;
  habitableZone: boolean;
  snowLine: boolean;
  moons: boolean;
  factions?: boolean;
  characters?: boolean;
}

export interface SystemLayerOptions {
  container: HTMLElement;
  /** the scrub position after motion advances it, throttled */
  onTime?: (years: number) => void;
  onFactionClick?: (factionId: string) => void;
  onCharacterClick?: (characterId: string) => void;
}

const ORBIT_SEGMENTS = 160;
const MOON_ECCENTRICITY = 0.02;

const BELT_COLORS: Record<BeltComposition, string> = {
  silicate: "#94a3b8",
  metallic: "#cbd5e1",
  icy: "#7dd3fc",
  debris: "#f97316"
};

const BELT_POINT_COUNTS: Record<BeltDensity, number> = {
  sparse: 180,
  moderate: 320,
  dense: 480
};

const STRUCTURE_COLORS: Record<SystemStructure["kind"], string> = {
  station: "#38bdf8",
  orbital: "#22c55e",
  ringworld: "#eab308",
  dyson: "#f59e0b"
};
const VESSEL_COLOR = "#22d3ee";

function createVesselMesh(vesselId: string, scale = 1): THREE.Mesh {
  const geom = new THREE.ConeGeometry(0.28 * scale, 1.05 * scale, 6);
  geom.rotateZ(Math.PI / 2);
  const mesh = new THREE.Mesh(
    geom,
    new THREE.MeshPhongMaterial({ color: VESSEL_COLOR, emissive: 0x0e7490, shininess: 18 })
  );
  mesh.userData.vesselId = vesselId;
  return mesh;
}

interface Flight {
  from: THREE.Quaternion;
  to: THREE.Quaternion;
  fromDistance: number;
  toDistance: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  started: number;
  duration: number;
}

interface LabelRecord {
  element: HTMLDivElement;
  object: THREE.Object3D;
  band: "system" | "moon";
}

interface SystemPinRecord {
  element: HTMLButtonElement;
  kind: "faction" | "character";
  nodeId: string;
  dx: number;
  dy: number;
}

interface MovingBody {
  mesh: THREE.Mesh;
  radius: number;
  eccentricity: number;
  angle0: number;
  periodDays?: number;
}

/**
 * The solar system drawn in the persistent globe's own scene: a star-centred frame translated so the
 * active body sits at the origin, its moons in a neighbourhood tier around it, orbits, labels and
 * the camera flight between the tiers. Presentation and picking only; it mutates no world state.
 */
export class SystemLayer {
  private readonly globeView: GlobeView;
  private readonly container: HTMLElement;
  private readonly root = new THREE.Group();
  private readonly frame = new THREE.Group();
  private readonly starGroup = new THREE.Group();
  private readonly orbitGroup = new THREE.Group();
  private readonly annotationGroup = new THREE.Group();
  private readonly beltGroup = new THREE.Group();
  private readonly structureGroup = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly moonGroup = new THREE.Group();
  private readonly labels = new Map<string, LabelRecord>();
  private readonly systemPins: SystemPinRecord[] = [];
  private readonly nodeAnchors = new Map<string, THREE.Object3D>();
  private readonly originAnchor = new THREE.Object3D();
  private readonly bodyMeshes = new Map<string, THREE.Mesh>();
  private readonly bodyTextures = new Map<string, HTMLCanvasElement>();
  private readonly planetMeshes = new Map<string, THREE.Mesh>();
  private readonly structureMeshes = new Map<string, THREE.Object3D>();
  private readonly orbitMaterials: Array<{ material: THREE.Material; base: number }> = [];
  private readonly disposables: Array<() => void> = [];
  private readonly moonDisposables: Array<() => void> = [];
  private readonly labelHost: HTMLDivElement;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly proj = new THREE.Vector3();
  private readonly starWorld = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();

  private model: SystemModel | null = null;
  private activeBodyId: string | null = null;
  private toggles: SystemToggles = {
    orbits: true,
    labels: true,
    habitableZone: true,
    snowLine: true,
    moons: true,
    factions: true,
    characters: true
  };
  private bodies: MovingBody[] = [];
  private moons: MovingBody[] = [];
  private giants: THREE.Mesh[] = [];
  private starLight: THREE.PointLight | null = null;
  private habitableZone: THREE.Mesh | null = null;
  private snowLine: THREE.Mesh | null = null;
  private anchorRadius = 0;
  private anchorEccentricity = 0;
  private anchorAngle = 0;
  private anchorPeriodDays: number | undefined;
  private time = 0;
  private motion = false;
  private lastTick = 0;
  private lastReport = 0;
  private readonly onTime?: (years: number) => void;
  private readonly onFactionClick?: (factionId: string) => void;
  private readonly onCharacterClick?: (characterId: string) => void;
  private flight: Flight | null = null;
  private focusBodyId: string | null = null;
  private focusedPlanetId: string | null = null;
  private focusDistance: number = SYSTEM_SCALE.tierOut;
  private moonHostId: string | null = null;
  private currentSystemMix = 0;
  private home: { direction: THREE.Vector3; distance: number } | null = null;
  private autoRotateBeforeFlight = false;
  private disposed = false;

  private readonly sun: THREE.DirectionalLight | null;
  private readonly sunTarget: THREE.Object3D | null;
  private readonly sunHome = new THREE.Vector3();
  private readonly ambient: THREE.AmbientLight | null;
  private readonly ambientHome: number;

  private readonly onWheel = (event: WheelEvent): void => {
    if (!this.model) return;
    if (this.focusedPlanetId !== null || this.focusBodyId !== null) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const target = this.globeView.controls.target;
      const offset = this.globeView.camera.position.clone().sub(target);
      const dist = offset.length();
      const px = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 800 : 1);
      const factor = Math.exp(Math.max(-200, Math.min(200, px)) * SYSTEM_SCALE.wheelFar);
      const nextDist = Math.max(2.2, Math.min(SYSTEM_SCALE.maxDistance, dist * factor));
      if (offset.lengthSq() < 1e-8) offset.set(0, 0.3, 1);
      offset.setLength(nextDist);

      const fadeStart = Math.max(this.focusDistance * 1.35, 10);
      const fadeEnd = Math.max(this.focusDistance * 2.2, 18);
      if (factor > 1 && nextDist > fadeStart && target.lengthSq() > 1e-8) {
        const pull = Math.min(1, Math.max(0, (nextDist - dist) / Math.max(1, fadeEnd - dist)));
        target.multiplyScalar(1 - pull);
      }

      this.globeView.camera.position.copy(target).add(offset);
      this.globeView.zoomTo = this.globeView.camera.position.length();

      if (nextDist >= fadeEnd) {
        this.focusBodyId = null;
        this.focusedPlanetId = null;
        this.clearMoonsContent();
        this.globeView.controls.target.set(0, 0, 0);
        this.globeView.zoomTo = this.globeView.camera.position.length();
      }
      return;
    }
    if (this.globeView.camera.position.length() <= SYSTEM_SCALE.vendorMaxDistance) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const px = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 800 : 1);
    this.globeView.zoomBy(Math.exp(Math.max(-200, Math.min(200, px)) * SYSTEM_SCALE.wheelFar));
  };

  constructor(globeView: GlobeView, options: SystemLayerOptions) {
    this.globeView = globeView;
    this.container = options.container;
    this.onTime = options.onTime;
    this.onFactionClick = options.onFactionClick;
    this.onCharacterClick = options.onCharacterClick;

    this.root.add(this.moonGroup, this.frame, this.originAnchor);
    this.frame.add(
      this.starGroup,
      this.orbitGroup,
      this.annotationGroup,
      this.beltGroup,
      this.structureGroup,
      this.bodyGroup
    );
    globeView.scene.add(this.root);

    this.sun = (globeView.camera.children.find(child => (child as THREE.DirectionalLight).isDirectionalLight) ??
      null) as THREE.DirectionalLight | null;
    this.sunTarget = this.sun?.target ?? null;
    if (this.sun) this.sunHome.copy(this.sun.position);
    this.ambient =
      (globeView.scene.children.find(child => (child as THREE.AmbientLight).isAmbientLight) as THREE.AmbientLight) ??
      null;
    this.ambientHome = this.ambient?.intensity ?? 3.5;

    this.labelHost = document.createElement("div");
    this.labelHost.className = "astral-system-labels";
    Object.assign(this.labelHost.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      overflow: "hidden"
    });
    this.container.appendChild(this.labelHost);

    this.container.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
  }

  isActive(): boolean {
    return this.model !== null;
  }

  /** True when the camera is zoomed out far enough for the solar system view to be active. */
  isInSystemTier(): boolean {
    return this.model !== null && this.currentSystemMix >= 0.5;
  }

  setModel(model: SystemModel, activeBodyId: string = model.homeworldId): void {
    this.clearContent();
    this.model = model;
    this.activeBodyId = activeBodyId;
    this.focusBodyId = null;
    this.focusedPlanetId = null;
    this.moonHostId = null;
    this.flight = null;
    this.globeView.globe.visible = true;
    this.globeView.controls.target.set(0, 0, 0);

    this.buildStar(model, starSceneRadius(model.star?.primary.mass ?? 1));
    this.buildAnnotations(model);

    const active =
      model.bodies.find(body => body.id === activeBodyId) ?? model.bodies.find(body => body.kind === "planet");
    if (!active) {
      this.anchorRadius = 0;
      this.anchorEccentricity = 0;
      this.anchorPeriodDays = undefined;
      this.anchorAngle = 0;
      this.applyTime();
      this.aimLights(0);
      return;
    }
    const parent = active.parentId ? (model.bodies.find(body => body.id === active.parentId) ?? null) : null;
    const anchor = parent ?? active;

    this.anchorRadius = orbitSceneRadius(anchor.orbit.semiMajorAxisAU);
    this.anchorEccentricity = anchor.orbit.eccentricity;
    this.anchorPeriodDays = anchor.orbit.periodDays;
    const offset = starOffsetForAnchor(this.anchorRadius, this.anchorEccentricity);
    this.anchorAngle = Math.atan2(-offset.z, -offset.x);

    this.buildOrbits(model, parent ? new Set([parent.id]) : new Set());
    this.buildBelts(model);
    this.buildStructures(model);
    this.buildBodies(model, active, parent);
    this.nodeAnchors.set(active.id, this.originAnchor);
    this.buildSystemPins(model);
    this.moonGroup.visible = false;

    this.applyTime();
    this.aimLights(0);
    if (this.globeView.camera.position.length() <= SYSTEM_SCALE.tierIn) this.captureHome(true);
  }

  clear(): void {
    this.clearContent();
    this.model = null;
    this.activeBodyId = null;
    this.focusBodyId = null;
    this.focusedPlanetId = null;
    this.moonHostId = null;
    this.currentSystemMix = 0;
    this.globeView.globe.visible = true;
    this.globeView.controls.target.set(0, 0, 0);
    if (this.sun) {
      this.sun.position.copy(this.sunHome);
      this.sunTarget?.position.set(0, 0, 0);
    }
    if (this.ambient) this.ambient.intensity = this.ambientHome;
    this.flight = null;
  }

  setToggles(patch: Partial<SystemToggles>): void {
    this.toggles = { ...this.toggles, ...patch };
    this.orbitGroup.visible = this.toggles.orbits && this.focusedPlanetId === null;
    if (this.habitableZone) this.habitableZone.visible = this.toggles.habitableZone && this.focusedPlanetId === null;
    if (this.snowLine) this.snowLine.visible = this.toggles.snowLine && this.focusedPlanetId === null;
    this.moonGroup.visible = this.toggles.moons && Boolean(this.focusedPlanetId && this.moons.length);
    for (const label of this.labels.values()) {
      if (!this.toggles.labels) label.element.style.display = "none";
    }
  }

  /** Set the scrub position (years); motion continues from here. */
  setTime(years: number): void {
    this.time = Math.max(0, Math.min(SYSTEM_SCALE.timeMaxYears, years));
    this.applyTime();
  }

  getTime(): number {
    return this.time;
  }

  /** Run or pause the clock. */
  setMotion(on: boolean): void {
    this.motion = on;
    this.lastTick = performance.now();
  }

  /** The sibling or moon under the pointer, if its tier is showing. */
  pick(clientX: number, clientY: number): CelestialBody | null {
    const hit = this.pickSystem(clientX, clientY);
    return hit?.kind === "body" ? hit.body : null;
  }

  /** Pick any body, belt, or structure under the pointer while the system tier is showing. */
  pickSystem(clientX: number, clientY: number): SystemPick | null {
    if (!this.model) return null;
    const inSystem = this.bodyGroup.visible;
    const inMoons = this.moonGroup.visible;
    if (!inSystem && !inMoons) return null;
    const rect = this.globeView.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.root.updateMatrixWorld(true);
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.globeView.camera);
    const targets: THREE.Object3D[] = [
      ...(inSystem ? this.bodyGroup.children.filter(obj => obj.visible) : []),
      ...(inSystem && this.structureGroup.visible ? this.structureGroup.children.filter(obj => obj.visible) : []),
      ...(inSystem && this.beltGroup.visible
        ? this.beltGroup.children.filter(obj => obj.visible && Boolean(obj.userData.beltId))
        : []),
      ...(inMoons
        ? this.moonGroup.children.filter(
            obj => obj.visible && Boolean(obj.userData.bodyId || obj.userData.structureId || obj.userData.vesselId)
          )
        : [])
    ];
    if (this.currentSystemMix >= 0.5 && this.activeBodyId && this.globeView.globe.visible) {
      targets.push(this.globeView.globe);
    }
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (!hit) return null;
    let pickedObj: THREE.Object3D | null = hit.object;
    while (
      pickedObj &&
      pickedObj !== this.globeView.globe &&
      !pickedObj.userData.bodyId &&
      !pickedObj.userData.structureId &&
      !pickedObj.userData.vesselId &&
      !pickedObj.userData.beltId
    ) {
      pickedObj = pickedObj.parent;
    }
    if (!pickedObj) return null;
    if (pickedObj === this.globeView.globe && this.activeBodyId) {
      const body = this.model.bodies.find(entry => entry.id === this.activeBodyId);
      return body ? { kind: "body", body, clientX, clientY } : null;
    }
    const bodyId = pickedObj.userData.bodyId as string | undefined;
    if (bodyId) {
      const body = this.model.bodies.find(entry => entry.id === bodyId);
      return body ? { kind: "body", body, clientX, clientY } : null;
    }
    const structureId = pickedObj.userData.structureId as string | undefined;
    if (structureId) {
      const structure = this.model.structures.find(entry => entry.id === structureId);
      return structure ? { kind: "structure", structure, clientX, clientY } : null;
    }
    const vesselId = pickedObj.userData.vesselId as string | undefined;
    if (vesselId) {
      const vessel = this.model.dockedVessels?.find(entry => entry.id === vesselId);
      return vessel ? { kind: "vessel", vessel, clientX, clientY } : null;
    }
    const beltId = pickedObj.userData.beltId as string | undefined;
    if (beltId) {
      const belt = this.model.belts.find(entry => entry.id === beltId);
      return belt ? { kind: "belt", belt, clientX, clientY } : null;
    }
    return null;
  }

  /** Swap in a baked preview texture (the placeholder colour stays for un-surveyed bodies). */
  setBodyTexture(bodyId: string, canvas: HTMLCanvasElement): void {
    this.bodyTextures.set(bodyId, canvas);
    const mesh = this.bodyMeshes.get(bodyId);
    if (mesh) this.applyCanvasTexture(mesh, canvas);
  }

  private applyCanvasTexture(mesh: THREE.Mesh, canvas: HTMLCanvasElement): void {
    const material = mesh.material as THREE.MeshPhongMaterial;
    if (!("map" in material)) return;
    material.map?.dispose();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    material.map = texture;
    material.color.set("#ffffff");
    material.needsUpdate = true;
  }

  /** Whether a sibling already wears a baked surface (the active body and giants never do). */
  hasTexture(bodyId: string): boolean {
    const mesh = this.bodyMeshes.get(bodyId);
    return this.bodyTextures.has(bodyId) || Boolean(mesh && (mesh.material as THREE.MeshPhongMaterial).map);
  }

  /** Forget the captured home view: the next fly-in lands along the current direction. */
  resetHome(): void {
    this.home = null;
  }

  flyOut(): void {
    if (!this.model) return;
    const model = this.model;
    const active = model.bodies.find(body => body.id === this.activeBodyId);
    const parent = active?.parentId ? model.bodies.find(body => body.id === active.parentId) : null;
    const anchor = parent ?? active;
    if (!anchor) return;
    this.focusBodyId = null;
    this.focusedPlanetId = null;
    this.clearMoonsContent();
    this.globeView.globe.visible = true;
    for (const mesh of this.planetMeshes.values()) mesh.visible = true;
    this.captureHome(this.globeView.camera.position.length() <= SYSTEM_SCALE.tierIn);
    const target = framingDirection([this.starWorld.x, this.starWorld.y, this.starWorld.z]);
    this.startFlight(new THREE.Vector3(target[0], target[1], target[2]), framingDistance(anchor.orbit.semiMajorAxisAU));
  }

  flyIn(): void {
    this.focusBodyId = null;
    this.focusedPlanetId = null;
    this.clearMoonsContent();
    this.globeView.globe.visible = true;
    for (const mesh of this.planetMeshes.values()) mesh.visible = true;
    const offset = this.globeView.camera.position.clone().sub(this.globeView.controls.target);
    const home = this.home ?? {
      direction: (offset.lengthSq() > 1e-8 ? offset : new THREE.Vector3(0, 0.3, 1)).normalize(),
      distance: SYSTEM_SCALE.homeDistance
    };
    this.startFlight(home.direction, home.distance);
  }

  /** Fly to frame a selected world, reveal only its moons + the sun, and hide all other worlds. */
  focusBody(bodyId: string): void {
    if (!this.model) return;
    const body = this.model.bodies.find(entry => entry.id === bodyId);
    if (!body) return;
    const hostPlanet =
      body.kind === "planet"
        ? body
        : ((body.parentId ? this.model.bodies.find(entry => entry.id === body.parentId) : undefined) ?? body);

    this.focusedPlanetId = hostPlanet.id;
    this.focusBodyId = body.id;
    this.ensureMoonsFor(hostPlanet);
    this.applyTime();

    this.root.updateMatrixWorld(true);
    const toTarget = this.bodyTargetPosition(body.id);
    const bodyRadius = bodySceneRadius(bodyRadiusEarth(body));
    const hostMoons = hostPlanet.astro.kind === "planet" ? hostPlanet.astro.moons : [];
    const maxMoonOrbit = hostMoons.length > 0 ? moonNeighbourhoodRadius(hostMoons.length - 1) : 0;
    const desiredDistance =
      body.kind === "moon" ? Math.max(3.5, bodyRadius * 6) : Math.max(7.5, bodyRadius * 6.5, maxMoonOrbit * 2.0);
    this.focusDistance = desiredDistance;

    const camera = this.globeView.camera;
    const currentTarget = this.globeView.controls.target;
    const toCamFromTarget = camera.position.clone().sub(toTarget);
    const direction =
      toCamFromTarget.lengthSq() > 0.25
        ? toCamFromTarget.normalize()
        : camera.position.clone().sub(currentTarget).normalize();
    if (direction.lengthSq() < 1e-6) {
      const [fx, fy, fz] = framingDirection([this.starWorld.x, this.starWorld.y, this.starWorld.z]);
      direction.set(fx, fy, fz);
    }
    direction.y = Math.max(direction.y, 0.26);
    direction.normalize();

    this.startFlight(direction, desiredDistance, toTarget);
  }

  /** Per frame, before the vendor renders: the clock, tiers, lights, labels, the flight. */
  update(): void {
    if (!this.model || this.disposed) return;

    const now = performance.now();
    if (this.motion) {
      const dt = Math.min(0.1, (now - this.lastTick) / 1000);
      this.time = Math.min(SYSTEM_SCALE.timeMaxYears, this.time + dt * SYSTEM_SCALE.timeSpeedYearsPerSecond);
      if (now - this.lastReport > SYSTEM_SCALE.timeReportMs) {
        this.lastReport = now;
        this.onTime?.(this.time);
      }
    }
    this.lastTick = now;
    this.applyTime();

    if (this.flight) {
      if (this.focusBodyId) this.flight.toTarget.copy(this.bodyTargetPosition(this.focusBodyId));
      this.stepFlight();
    } else if (this.focusBodyId && this.focusBodyId !== this.activeBodyId) {
      const nextTarget = this.bodyTargetPosition(this.focusBodyId);
      const delta = nextTarget.sub(this.globeView.controls.target);
      if (delta.lengthSq() > 1e-10) {
        this.globeView.controls.target.add(delta);
        this.globeView.camera.position.add(delta);
        this.globeView.zoomTo = this.globeView.camera.position.length();
      }
    }

    let mix = 0;
    let othersMix = 0;
    let moonMix = 0;

    if (this.focusedPlanetId === null) {
      const distance = this.globeView.camera.position.length();
      mix = systemTierMix(distance);
      othersMix = mix;
      moonMix = 0;
      this.globeView.globe.visible = true;
      for (const mesh of this.planetMeshes.values()) mesh.visible = true;
    } else {
      const targetDistance = this.globeView.camera.position.distanceTo(this.globeView.controls.target);
      const fadeStart = Math.max(this.focusDistance * 1.35, 10);
      const fadeEnd = Math.max(this.focusDistance * 2.2, 18);
      const rawFade = this.flight
        ? 0
        : Math.max(0, Math.min(1, (targetDistance - fadeStart) / Math.max(0.01, fadeEnd - fadeStart)));
      const fade = rawFade * rawFade * (3 - 2 * rawFade);
      mix = 1;
      othersMix = fade;
      moonMix = this.moons.length ? 1 - fade : 0;

      const activeBody = this.activeBodyId ? this.model.bodies.find(body => body.id === this.activeBodyId) : undefined;
      this.globeView.globe.visible =
        this.focusedPlanetId === this.activeBodyId || activeBody?.parentId === this.focusedPlanetId || othersMix > 0.15;
      for (const [id, mesh] of this.planetMeshes) {
        mesh.visible = id === this.focusedPlanetId || othersMix > 0.15;
      }
    }

    this.currentSystemMix = mix;
    this.root.visible = mix > 0.001 || moonMix > 0.001;
    this.frame.visible = mix > 0.001;
    this.starGroup.visible = mix > 0.004;
    this.beltGroup.visible = mix > 0.02 && othersMix > 0.05;
    this.structureGroup.visible = mix > 0.02 && (this.focusedPlanetId === null || othersMix > 0.05);
    this.bodyGroup.visible = mix > 0.02;
    this.orbitGroup.visible = this.toggles.orbits && othersMix > 0.01;
    this.moonGroup.visible = this.toggles.moons && moonMix > 0.02;

    for (const orbit of this.orbitMaterials) {
      (orbit.material as THREE.LineBasicMaterial).opacity = orbit.base * othersMix;
    }
    if (this.habitableZone) {
      (this.habitableZone.material as THREE.MeshBasicMaterial).opacity = 0.05 * othersMix;
      this.habitableZone.visible = this.toggles.habitableZone && othersMix > 0.01;
    }
    if (this.snowLine) {
      (this.snowLine.material as THREE.MeshBasicMaterial).opacity = 0.03 * othersMix;
      this.snowLine.visible = this.toggles.snowLine && othersMix > 0.01;
    }
    if (this.starLight) {
      this.starLight.intensity = 2.4 * mix;
      this.starLight.visible = mix > 0.01;
    }
    this.aimLights(mix);
    this.updateLabels(mix, othersMix, moonMix);
  }

  dispose(): void {
    this.disposed = true;
    this.container.removeEventListener("wheel", this.onWheel, { capture: true });
    this.clear();
    this.globeView.scene.remove(this.root);
    this.labelHost.remove();
  }

  // ── scene building ──────────────────────────────────────────────────────────

  private buildStar(model: SystemModel, radius: number): void {
    const color = starColor(model.star?.primary.spectral);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.MeshBasicMaterial({ color }));
    this.starGroup.add(mesh);
    this.track(mesh);

    const glowTexture = new THREE.CanvasTexture(createGlowTexture());
    glowTexture.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    glow.scale.setScalar(radius * 7);
    this.starGroup.add(glow);
    this.track(glow);

    this.starLight = new THREE.PointLight(new THREE.Color(color), 0, 0, 0);
    this.starGroup.add(this.starLight);

    const name = model.star?.primary.name || model.name || "Primary";
    const spectral = model.star?.primary.spectral ?? "G";
    this.addLabel("star", `${name} · ${spectral}`, mesh, "system", color);
  }

  private buildAnnotations(model: SystemModel): void {
    const luminosity = model.star?.primary.luminosity;
    if (!luminosity || luminosity <= 0) return;
    this.habitableZone = this.annulus(
      orbitSceneRadius(0.95 * Math.sqrt(luminosity)),
      orbitSceneRadius(1.37 * Math.sqrt(luminosity)),
      0x38f8b0
    );
    this.snowLine = this.annulus(
      orbitSceneRadius(2.7 * Math.sqrt(luminosity)),
      orbitSceneRadius(2.75 * Math.sqrt(luminosity)),
      0x8fd3ff
    );
  }

  private annulus(inner: number, outer: number, color: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(inner, Math.max(inner + 0.01, outer), 128, 1),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    this.annotationGroup.add(mesh);
    this.track(mesh);
    return mesh;
  }

  private addOrbitRing(radius: number, eccentricity: number, baseOpacity: number): void {
    const points: THREE.Vector3[] = [];
    for (let step = 0; step < ORBIT_SEGMENTS; step++) {
      const angle = (step / ORBIT_SEGMENTS) * Math.PI * 2;
      const point = orbitPoint(radius, eccentricity, angle);
      points.push(new THREE.Vector3(point.x, 0, point.z));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: 0x7f9fc4,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const line = new THREE.LineLoop(geometry, material);
    this.orbitGroup.add(line);
    this.track(line);
    this.orbitMaterials.push({ material, base: baseOpacity });
  }

  private buildBelts(model: SystemModel): void {
    for (const belt of model.belts) {
      const rInner = orbitSceneRadius(belt.innerAU);
      const rOuter = Math.max(rInner + 0.5, orbitSceneRadius(belt.outerAU));
      const rMid = (rInner + rOuter) / 2;
      const composition = belt.composition ?? "silicate";
      const density = belt.density ?? "moderate";
      const count = BELT_POINT_COUNTS[density];
      const color = BELT_COLORS[composition];
      const rng = createRng(`${model.systemSeed}/${belt.id}/3d`);

      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const radius = rInner + Math.sqrt(rng.range(0, 1)) * (rOuter - rInner);
        const angle = rng.range(0, Math.PI * 2);
        positions[i * 3] = radius * Math.cos(angle);
        positions[i * 3 + 1] = rng.range(-0.18, 0.18);
        positions[i * 3 + 2] = radius * Math.sin(angle);
      }
      const cloudGeo = new THREE.BufferGeometry();
      cloudGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const cloud = new THREE.Points(
        cloudGeo,
        new THREE.PointsMaterial({ color, size: 0.14, transparent: true, opacity: 0.72, depthWrite: false })
      );
      this.beltGroup.add(cloud);
      this.track(cloud);

      const collider = new THREE.Mesh(
        new THREE.RingGeometry(rInner, rOuter, 64, 1),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.04,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      collider.rotation.x = -Math.PI / 2;
      collider.userData.beltId = belt.id;
      this.beltGroup.add(collider);
      this.track(collider);

      const labelAnchor = new THREE.Object3D();
      labelAnchor.position.set(rMid * Math.cos(0.45), 0, rMid * Math.sin(0.45));
      this.beltGroup.add(labelAnchor);
      this.nodeAnchors.set(belt.id, labelAnchor);
      this.addLabel(belt.id, belt.name, labelAnchor, "system", color);
    }
  }

  private buildStructures(model: SystemModel): void {
    const starMass = Math.max(0.08, model.star?.primary.mass ?? 1);
    const starRadius = starSceneRadius(starMass);
    for (let idx = 0; idx < model.structures.length; idx++) {
      const structure = model.structures[idx]!;
      const color = STRUCTURE_COLORS[structure.kind];
      const anchor = structure.anchor;

      if (anchor.type === "star") {
        const r = orbitSceneRadius(anchor.orbitAU);
        if (structure.kind === "ringworld") {
          const band = new THREE.Mesh(
            new THREE.CylinderGeometry(r, r, 0.42, 72, 1, true),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
          );
          band.userData.structureId = structure.id;
          this.structureGroup.add(band);
          this.structureMeshes.set(structure.id, band);
          this.track(band);

          const labelAnchor = new THREE.Object3D();
          labelAnchor.position.set(r, 0.3, 0);
          this.structureGroup.add(labelAnchor);
          this.nodeAnchors.set(structure.id, labelAnchor);
          this.addLabel(structure.id, structure.name, labelAnchor, "system", color);
          continue;
        }
        if (structure.kind === "dyson") {
          const shellR = Math.max(starRadius + 0.65, r);
          const cage = new THREE.Mesh(
            new THREE.IcosahedronGeometry(shellR, 1),
            new THREE.MeshBasicMaterial({
              color,
              wireframe: true,
              transparent: true,
              opacity: 0.2 + 0.65 * (structure.completionPct / 100)
            })
          );
          cage.userData.structureId = structure.id;
          this.structureGroup.add(cage);
          this.structureMeshes.set(structure.id, cage);
          this.track(cage);

          const labelAnchor = new THREE.Object3D();
          labelAnchor.position.set(0, shellR * 0.75, 0);
          this.structureGroup.add(labelAnchor);
          this.nodeAnchors.set(structure.id, labelAnchor);
          this.addLabel(structure.id, structure.name, labelAnchor, "system", color);
          continue;
        }

        const mesh =
          structure.kind === "orbital"
            ? new THREE.Mesh(
                new THREE.TorusGeometry(0.62, 0.12, 12, 36),
                new THREE.MeshPhongMaterial({ color, emissive: 0x14532d, shininess: 10 })
              )
            : new THREE.Mesh(
                new THREE.OctahedronGeometry(0.45, 0),
                new THREE.MeshPhongMaterial({ color, emissive: 0x0c4a6e, shininess: 12 })
              );
        if (structure.kind === "orbital") {
          mesh.rotation.x = 0.45;
          const hitDisc = new THREE.Mesh(
            new THREE.CircleGeometry(0.65, 24),
            new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
          );
          hitDisc.rotation.x = -Math.PI / 2 + 0.45;
          hitDisc.userData.structureId = structure.id;
          mesh.add(hitDisc);
          this.track(hitDisc);
        }
        mesh.userData.structureId = structure.id;
        this.structureGroup.add(mesh);
        this.structureMeshes.set(structure.id, mesh);
        this.track(mesh);
        this.addOrbitRing(r, 0.01, 0.22);
        this.bodies.push({
          mesh,
          radius: r,
          eccentricity: 0.01,
          angle0: idx * 1.1,
          periodDays: Math.sqrt(anchor.orbitAU ** 3 / starMass) * 365.25
        });
        this.addLabel(structure.id, structure.name, mesh, "system", color);
      } else if (anchor.type === "belt") {
        const belt = model.belts.find(b => b.id === anchor.beltId);
        if (!belt) continue;
        const midAU = (belt.innerAU + belt.outerAU) / 2;
        const r = orbitSceneRadius(midAU);
        const mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.42, 0),
          new THREE.MeshPhongMaterial({ color, emissive: 0x0c4a6e, shininess: 12 })
        );
        mesh.userData.structureId = structure.id;
        this.structureGroup.add(mesh);
        this.structureMeshes.set(structure.id, mesh);
        this.track(mesh);
        this.bodies.push({
          mesh,
          radius: r,
          eccentricity: 0.02,
          angle0: idx * 1.7 + 0.8,
          periodDays: Math.sqrt(midAU ** 3 / starMass) * 365.25
        });
        this.addLabel(structure.id, structure.name, mesh, "system", color);
      }
    }

    const dockedVessels: SectorVessel[] = (model.dockedVessels ?? []).filter(v => v.location.kind === "system");
    for (let idx = 0; idx < dockedVessels.length; idx++) {
      const vessel = dockedVessels[idx]!;
      if (vessel.location.kind !== "system") continue;
      const anchor = vessel.location.anchor;
      let orbitAU: number | null = null;
      if (anchor.type === "star") {
        orbitAU = anchor.orbitAU;
      } else if (anchor.type === "belt") {
        const belt = model.belts.find(b => b.id === anchor.beltId);
        orbitAU = belt ? (belt.innerAU + belt.outerAU) / 2 : null;
      } else if (anchor.type === "body") {
        const host = model.bodies.find(b => b.id === anchor.parentId);
        const isActiveGroup =
          host && (host.id === this.activeBodyId || (host.kind === "moon" && host.parentId === this.activeBodyId));
        if (host && !isActiveGroup) {
          const planet = host.kind === "moon" && host.parentId ? model.bodies.find(b => b.id === host.parentId) : host;
          orbitAU = planet?.orbit.semiMajorAxisAU ?? host.orbit.semiMajorAxisAU;
        }
      }
      if (orbitAU === null || !Number.isFinite(orbitAU)) continue;
      const r = orbitSceneRadius(orbitAU);
      const mesh = createVesselMesh(vessel.id, 1);
      this.structureGroup.add(mesh);
      this.structureMeshes.set(vessel.id, mesh);
      this.track(mesh);
      if (anchor.type === "star") this.addOrbitRing(r, 0.01, 0.22);
      this.bodies.push({
        mesh,
        radius: r,
        eccentricity: 0.01,
        angle0: idx * 1.45 + 0.35,
        periodDays: Math.sqrt(Math.max(0.05, orbitAU) ** 3 / starMass) * 365.25
      });
      this.addLabel(vessel.id, vessel.name, mesh, "system", VESSEL_COLOR);
    }
  }

  private buildOrbits(model: SystemModel, excluded: Set<string>): void {
    for (const body of model.bodies) {
      if (body.kind !== "planet" || excluded.has(body.id)) continue;
      this.addOrbitRing(
        orbitSceneRadius(body.orbit.semiMajorAxisAU),
        body.orbit.eccentricity,
        body.id === this.activeBodyId ? 0.5 : 0.26
      );
    }
  }

  private buildBodies(model: SystemModel, active: CelestialBody, parent: CelestialBody | null): void {
    for (const body of model.bodies) {
      if (body.kind !== "planet" || body.id === active.id) continue;
      if (parent && body.id === parent.id) {
        this.buildBody(body, new THREE.Vector3(4, 0, 0));
        continue;
      }
      this.buildBody(body, new THREE.Vector3());
      this.bodies.push({
        mesh: this.bodyMeshes.get(body.id)!,
        radius: orbitSceneRadius(body.orbit.semiMajorAxisAU),
        eccentricity: body.orbit.eccentricity,
        angle0: body.orbit.angleRad,
        periodDays: body.orbit.periodDays
      });
    }
  }

  private buildBody(body: CelestialBody, position: THREE.Vector3): void {
    const radius = bodySceneRadius(bodyRadiusEarth(body));
    const geometry = new THREE.SphereGeometry(radius, 48, 32);
    const isGiant = isGiantBody(body);
    const material = isGiant
      ? createGasGiantMaterial({
          bodyId: body.id,
          variant: gasGiantVariantFor(body),
          starPosition: this.starWorld
        })
      : new THREE.MeshPhongMaterial({
          color: bodySwatchColor(body),
          shininess: 4,
          specular: new THREE.Color(0x111111)
        });
    const mesh = new THREE.Mesh(geometry, material);
    if (!isGiant) {
      const baked = this.bodyTextures.get(body.id);
      if (baked) this.applyCanvasTexture(mesh, baked);
    }
    mesh.position.copy(position);
    mesh.userData.bodyId = body.id;
    this.bodyGroup.add(mesh);
    this.bodyMeshes.set(body.id, mesh);
    this.planetMeshes.set(body.id, mesh);
    this.track(mesh);
    if (isGiant) this.giants.push(mesh);

    if (hasRings(body) && isGiant) {
      const ring = this.createRing(body.id, radius);
      mesh.add(ring);
      this.track(ring);
    }
    this.addLabel(body.id, body.name, mesh, "system", bodySwatchColor(body));
    this.nodeAnchors.set(body.id, mesh);
  }

  private buildSystemPins(model: SystemModel): void {
    const factionCounts = new Map<string, number>();
    for (const faction of model.factions ?? []) {
      if (faction.removed) continue;
      const nodes = [
        { nodeId: faction.hqNodeId, isHq: true, label: faction.icon || "⚔️", title: `${faction.name} (HQ)` },
        ...faction.outposts
          .filter(op => !op.pillaged)
          .map(op => ({
            nodeId: op.nodeId,
            isHq: false,
            label: String(op.tier),
            title: `${faction.name} (Outpost T${op.tier})`
          }))
      ];
      for (const item of nodes) {
        const idx = factionCounts.get(item.nodeId) ?? 0;
        factionCounts.set(item.nodeId, idx + 1);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.title = item.title;
        btn.textContent = item.label;
        Object.assign(btn.style, {
          position: "absolute",
          transform: "translate(-50%, -50%)",
          display: "none",
          pointerEvents: "auto",
          cursor: "pointer",
          background: faction.color,
          color: "#f8fafc",
          border: "1px solid rgba(15, 23, 42, 0.9)",
          borderRadius: "999px",
          fontSize: item.isHq ? "10px" : "9px",
          fontWeight: "700",
          lineHeight: "1",
          padding: item.isHq ? "2px 5px" : "2px 4px",
          boxShadow: "0 1px 4px rgba(0, 0, 0, 0.65)"
        });
        btn.addEventListener("click", event => {
          event.stopPropagation();
          this.onFactionClick?.(faction.id);
        });
        this.labelHost.appendChild(btn);
        this.systemPins.push({
          element: btn,
          kind: "faction",
          nodeId: item.nodeId,
          dx: (idx - 0.5) * 18,
          dy: -16
        });
      }
    }

    const charCounts = new Map<string, number>();
    for (const character of model.characters ?? []) {
      if (character.removed || character.death !== undefined || !character.locationNodeId) continue;
      const idx = charCounts.get(character.locationNodeId) ?? 0;
      charCounts.set(character.locationNodeId, idx + 1);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.title = `${character.name}${character.hero ? " (Hero)" : ""}`;
      btn.textContent = character.hero ? "★" : "•";
      Object.assign(btn.style, {
        position: "absolute",
        transform: "translate(-50%, -50%)",
        display: "none",
        pointerEvents: "auto",
        cursor: "pointer",
        background: character.hero ? "#f59e0b" : "#38bdf8",
        color: "#0f172a",
        border: "1px solid rgba(15, 23, 42, 0.9)",
        borderRadius: "999px",
        fontSize: character.hero ? "10px" : "9px",
        fontWeight: "700",
        lineHeight: "1",
        padding: "2px 5px",
        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.65)"
      });
      btn.addEventListener("click", event => {
        event.stopPropagation();
        this.onCharacterClick?.(character.id);
      });
      this.labelHost.appendChild(btn);
      this.systemPins.push({
        element: btn,
        kind: "character",
        nodeId: character.locationNodeId,
        dx: (idx - 0.5) * 16,
        dy: 16
      });
    }
  }

  private ensureMoonsFor(hostPlanet: CelestialBody): void {
    if (!this.model || this.moonHostId === hostPlanet.id) return;
    this.clearMoonsContent();
    this.moonHostId = hostPlanet.id;
    this.buildMoons(this.model, hostPlanet);
  }

  private buildMoons(model: SystemModel, active: CelestialBody): void {
    const moons = active.astro.kind === "planet" ? active.astro.moons : [];
    moons.forEach((moon, index) => {
      const catalog = model.bodies.find(body => body.id === `${active.id}-moon-${index}`);
      if (!catalog || catalog.id === this.activeBodyId) return;
      const radius = moonNeighbourhoodRadius(index);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(bodySceneRadius(bodyRadiusEarth(catalog)) * 0.85, 32, 24),
        new THREE.MeshPhongMaterial({
          color: bodySwatchColor(catalog),
          shininess: 2,
          specular: new THREE.Color(0x111111)
        })
      );
      mesh.userData.bodyId = catalog.id;
      const baked = this.bodyTextures.get(catalog.id);
      if (baked) this.applyCanvasTexture(mesh, baked);
      this.moonGroup.add(mesh);
      this.bodyMeshes.set(catalog.id, mesh);
      this.track(mesh, this.moonDisposables);

      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(
          Array.from({ length: 96 }, (_, step) => {
            const point = orbitPoint(radius, MOON_ECCENTRICITY, (step / 96) * Math.PI * 2);
            return new THREE.Vector3(point.x, 0, point.z);
          })
        ),
        new THREE.LineBasicMaterial({ color: 0x7f9fc4, transparent: true, opacity: 0.18, depthWrite: false })
      );
      this.moonGroup.add(ring);
      this.track(ring, this.moonDisposables);

      this.moons.push({
        mesh,
        radius,
        eccentricity: MOON_ECCENTRICITY,
        angle0: moon.pos?.angleDeg ? (moon.pos.angleDeg * Math.PI) / 180 : index * 2.4,
        periodDays: catalog.orbit.periodDays
      });
      this.addLabel(catalog.id, catalog.name, mesh, "moon", bodySwatchColor(catalog));
    });

    const hostStations = model.structures.filter(s => {
      if (s.anchor.type !== "body") return false;
      const pid = s.anchor.parentId;
      return pid === active.id || moons.some((_, i) => `${active.id}-moon-${i}` === pid);
    });
    hostStations.forEach((station, idx) => {
      const radius = moonNeighbourhoodRadius(moons.length + idx);
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshPhongMaterial({ color: STRUCTURE_COLORS.station, emissive: 0x0c4a6e, shininess: 12 })
      );
      mesh.userData.structureId = station.id;
      this.moonGroup.add(mesh);
      this.track(mesh, this.moonDisposables);
      this.moons.push({
        mesh,
        radius,
        eccentricity: MOON_ECCENTRICITY,
        angle0: idx * 2.1 + 0.6,
        periodDays: 14 + idx * 7
      });
      this.addLabel(station.id, station.name, mesh, "moon", STRUCTURE_COLORS.station);
    });

    const hostVessels = (model.dockedVessels ?? []).filter(v => {
      if (v.location.kind !== "system" || v.location.anchor.type !== "body") return false;
      const pid = v.location.anchor.parentId;
      return pid === active.id || moons.some((_, i) => `${active.id}-moon-${i}` === pid);
    });
    hostVessels.forEach((vessel, idx) => {
      const radius = moonNeighbourhoodRadius(moons.length + hostStations.length + idx);
      const mesh = createVesselMesh(vessel.id, 0.72);
      this.moonGroup.add(mesh);
      this.track(mesh, this.moonDisposables);
      this.moons.push({
        mesh,
        radius,
        eccentricity: MOON_ECCENTRICITY,
        angle0: idx * 2.3 + 1.1,
        periodDays: 12 + idx * 5
      });
      this.addLabel(vessel.id, vessel.name, mesh, "moon", VESSEL_COLOR);
    });
  }

  private createRing(bodyId: string, radius: number): THREE.Mesh {
    const texture = new THREE.CanvasTexture(createRingTexture(bodyId));
    texture.colorSpace = THREE.SRGBColorSpace;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.35, radius * 2.1, 96, 1),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2 + 0.32;
    return ring;
  }

  private addLabel(id: string, text: string, object: THREE.Object3D, band: "system" | "moon", color: string): void {
    const element = document.createElement("div");
    element.className = "astral-system-label";
    Object.assign(element.style, {
      position: "absolute",
      transform: "translate(-50%, -50%)",
      display: "none",
      whiteSpace: "nowrap",
      fontFamily: "inherit",
      fontSize: "11px",
      letterSpacing: "0.02em",
      color: "#e2e8f0",
      textShadow: "0 1px 4px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)",
      pointerEvents: "none"
    });
    const dot = document.createElement("span");
    Object.assign(dot.style, {
      display: "inline-block",
      width: "6px",
      height: "6px",
      marginRight: "5px",
      borderRadius: "999px",
      background: color,
      boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
      verticalAlign: "middle"
    });
    element.append(dot, document.createTextNode(text));
    this.labelHost.appendChild(element);
    this.labels.set(id, { element, object, band });
  }

  /** Put every moving body at its angle for the current time, and translate the frame. */
  private applyTime(): void {
    const anchor = orbitPoint(
      this.anchorRadius,
      this.anchorEccentricity,
      orbitAngle(this.anchorAngle, this.anchorPeriodDays, this.time)
    );
    this.frame.position.set(-anchor.x, 0, -anchor.z);
    this.starWorld.copy(this.frame.position);

    for (const body of this.bodies) {
      const point = orbitPoint(body.radius, body.eccentricity, orbitAngle(body.angle0, body.periodDays, this.time));
      body.mesh.position.set(point.x, 0, point.z);
    }
    for (const moon of this.moons) {
      const point = orbitPoint(moon.radius, moon.eccentricity, orbitAngle(moon.angle0, moon.periodDays, this.time));
      moon.mesh.position.set(point.x, 0, point.z);
    }
    this.moonGroup.position.copy(this.focusedPlanetId ? this.bodyTargetPosition(this.focusedPlanetId) : this.origin);
    for (const giant of this.giants) {
      const material = giant.material as THREE.ShaderMaterial;
      const uniform = material.uniforms?.starPosition as { value: THREE.Vector3 } | undefined;
      uniform?.value.copy(this.starWorld);
    }
  }

  private updateLabels(systemMix: number, othersMix: number, moonMix: number): void {
    const canvas = this.globeView.canvas;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const camera = this.globeView.camera;
    camera.updateMatrixWorld();
    for (const [id, label] of this.labels.entries()) {
      const mix =
        label.band === "moon" ? moonMix : id === "star" || id === this.focusedPlanetId ? systemMix : othersMix;
      if (!this.toggles.labels || mix < 0.06) {
        label.element.style.display = "none";
        continue;
      }
      label.object.getWorldPosition(this.proj);
      this.proj.project(camera);
      if (this.proj.z > 1) {
        label.element.style.display = "none";
        continue;
      }
      const x = (this.proj.x * 0.5 + 0.5) * width;
      const y = (-this.proj.y * 0.5 + 0.5) * height;
      if (x < -60 || x > width + 60 || y < -20 || y > height + 20) {
        label.element.style.display = "none";
        continue;
      }
      label.element.style.display = "block";
      label.element.style.left = `${x.toFixed(1)}px`;
      label.element.style.top = `${y.toFixed(1)}px`;
      label.element.style.opacity = String(Math.min(1, mix * 1.4));
    }

    for (const pin of this.systemPins) {
      const enabled = pin.kind === "faction" ? this.toggles.factions !== false : this.toggles.characters !== false;
      if (!enabled || othersMix < 0.15) {
        pin.element.style.display = "none";
        continue;
      }
      const body = this.model?.bodies.find(b => b.id === pin.nodeId);
      const anchor =
        this.nodeAnchors.get(pin.nodeId) ??
        this.structureMeshes.get(pin.nodeId) ??
        (body?.parentId ? this.nodeAnchors.get(body.parentId) : undefined);
      if (!anchor) {
        pin.element.style.display = "none";
        continue;
      }
      anchor.getWorldPosition(this.proj);
      this.proj.project(camera);
      if (this.proj.z > 1) {
        pin.element.style.display = "none";
        continue;
      }
      const x = (this.proj.x * 0.5 + 0.5) * width + pin.dx;
      const y = (-this.proj.y * 0.5 + 0.5) * height + pin.dy;
      if (x < -40 || x > width + 40 || y < -20 || y > height + 20) {
        pin.element.style.display = "none";
        continue;
      }
      pin.element.style.display = "block";
      pin.element.style.left = `${x.toFixed(1)}px`;
      pin.element.style.top = `${y.toFixed(1)}px`;
      pin.element.style.opacity = String(Math.min(1, othersMix * 1.4));
    }
  }

  private aimLights(mix: number): void {
    if (this.sun) {
      const camera = this.globeView.camera;
      camera.updateMatrixWorld();
      const starLocal = camera.worldToLocal(this.starWorld.clone());
      const planetLocal = camera.worldToLocal(new THREE.Vector3(0, 0, 0));
      this.sun.position.copy(this.sunHome).lerp(starLocal, mix);
      this.sunTarget?.position.set(0, 0, 0).lerp(planetLocal, mix);
    }
    if (this.ambient) this.ambient.intensity = this.ambientHome + (0.9 - this.ambientHome) * mix;
  }

  // ── camera flight ───────────────────────────────────────────────────────────

  private bodyTargetPosition(bodyId: string | null, out = new THREE.Vector3()): THREE.Vector3 {
    if (!bodyId || bodyId === this.activeBodyId) return out.set(0, 0, 0);
    const mesh = this.bodyMeshes.get(bodyId);
    if (!mesh) return out.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    return mesh.getWorldPosition(out);
  }

  private captureHome(force = false): void {
    if (this.home && !force) return;
    const position = this.globeView.camera.position;
    this.home = { direction: position.clone().normalize(), distance: position.length() };
  }

  private startFlight(direction: THREE.Vector3, distance: number, toTarget = new THREE.Vector3()): void {
    const camera = this.globeView.camera;
    const fromTarget = this.globeView.controls.target.clone();
    const fromOffset = camera.position.clone().sub(fromTarget);
    const fromDistance = Math.max(1.4, fromOffset.length());
    const fromDirection =
      fromOffset.lengthSq() > 1e-8 ? fromOffset.normalize() : new THREE.Vector3(0, 0.3, 1).normalize();
    const from = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fromDirection);
    const to = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    this.autoRotateBeforeFlight = this.globeView.controls.autoRotate;
    this.globeView.controls.autoRotate = false;
    this.flight = {
      from,
      to,
      fromDistance,
      toDistance: distance,
      fromTarget,
      toTarget: toTarget.clone(),
      started: performance.now(),
      duration: SYSTEM_SCALE.flightMs
    };
  }

  private stepFlight(): void {
    const flight = this.flight;
    if (!flight) return;
    const t = Math.min(1, (performance.now() - flight.started) / flight.duration);
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const quaternion = new THREE.Quaternion().slerpQuaternions(flight.from, flight.to, eased);
    const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize();
    const distance = Math.exp(
      Math.log(flight.fromDistance) + (Math.log(flight.toDistance) - Math.log(flight.fromDistance)) * eased
    );
    const target = flight.fromTarget.clone().lerp(flight.toTarget, eased);
    this.globeView.controls.target.copy(target);
    this.globeView.camera.position.copy(target).addScaledVector(direction, distance);
    this.globeView.zoomTo = this.globeView.camera.position.length();
    if (t >= 1) {
      this.flight = null;
      this.globeView.controls.autoRotate = this.autoRotateBeforeFlight;
    }
  }

  // ── teardown ────────────────────────────────────────────────────────────────

  private clearMoonsContent(): void {
    this.moonHostId = null;
    for (const [id, label] of this.labels.entries()) {
      if (label.band !== "moon") continue;
      label.element.remove();
      this.labels.delete(id);
    }
    for (const moon of this.moons) {
      const bodyId = moon.mesh.userData.bodyId as string | undefined;
      if (bodyId) this.bodyMeshes.delete(bodyId);
    }
    this.moons = [];
    while (this.moonGroup.children.length) this.moonGroup.remove(this.moonGroup.children[0]!);
    for (const dispose of this.moonDisposables.splice(0)) dispose();
  }

  private clearContent(): void {
    for (const label of this.labels.values()) label.element.remove();
    this.labels.clear();
    for (const pin of this.systemPins.splice(0)) pin.element.remove();
    this.nodeAnchors.clear();
    this.bodyMeshes.clear();
    this.bodyTextures.clear();
    this.planetMeshes.clear();
    this.structureMeshes.clear();
    this.bodies = [];
    this.moons = [];
    this.giants = [];
    this.moonHostId = null;
    this.orbitMaterials.length = 0;
    this.habitableZone = null;
    this.snowLine = null;
    if (this.starLight) {
      this.starGroup.remove(this.starLight);
      this.starLight.dispose();
      this.starLight = null;
    }
    for (const group of [
      this.starGroup,
      this.orbitGroup,
      this.annotationGroup,
      this.beltGroup,
      this.structureGroup,
      this.bodyGroup,
      this.moonGroup
    ]) {
      while (group.children.length) group.remove(group.children[0]!);
    }
    for (const dispose of this.moonDisposables.splice(0)) dispose();
    for (const dispose of this.disposables.splice(0)) dispose();
  }

  private track(object: THREE.Object3D, bucket: Array<() => void> = this.disposables): void {
    bucket.push(() => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) {
        for (const entry of material) this.disposeMaterial(entry);
      } else if (material) this.disposeMaterial(material);
    });
  }

  private disposeMaterial(material: THREE.Material): void {
    const map = (material as THREE.MeshBasicMaterial).map;
    map?.dispose();
    material.dispose();
  }
}
