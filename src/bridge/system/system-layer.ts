import type { GlobeView } from "@orogen/v2/js/app/globe-view.js";
import * as THREE from "three";
import type { CelestialBody } from "@/model/system/solar-system";
import { createGasGiantMaterial } from "./gas-giant-material";
import {
  bodyRadiusEarth,
  bodySwatchColor,
  createGlowTexture,
  createRingTexture,
  hasRings,
  starColor
} from "./system-look";
import type { SystemModel } from "./system-model";
import {
  bodySceneRadius,
  framingDirection,
  framingDistance,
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
}

export interface SystemLayerOptions {
  container: HTMLElement;
}

const ORBIT_SEGMENTS = 160;

interface Flight {
  from: THREE.Quaternion;
  to: THREE.Quaternion;
  fromDistance: number;
  toDistance: number;
  started: number;
  duration: number;
}

interface LabelRecord {
  element: HTMLDivElement;
  position: THREE.Vector3;
}

/**
 * The solar system drawn in the persistent globe's own scene: the star, the compressed orbits,
 * the sibling planets, DOM labels, and the camera flight out of and back into the planet tier.
 * Presentation and picking only; it mutates no world state.
 */
export class SystemLayer {
  private readonly globeView: GlobeView;
  private readonly container: HTMLElement;
  private readonly root = new THREE.Group();
  private readonly starGroup = new THREE.Group();
  private readonly orbitGroup = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly labels = new Map<string, LabelRecord>();
  private readonly bodyMeshes = new Map<string, THREE.Mesh>();
  private readonly orbitMaterials: Array<{ material: THREE.Material; base: number }> = [];
  private readonly disposables: Array<() => void> = [];
  private readonly labelHost: HTMLDivElement;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly proj = new THREE.Vector3();

  private model: SystemModel | null = null;
  private activeBodyId: string | null = null;
  private toggles: SystemToggles = { orbits: true, labels: true, habitableZone: true };
  private starPosition = new THREE.Vector3();
  private starLight: THREE.PointLight | null = null;
  private habitableZone: THREE.Mesh | null = null;
  private flight: Flight | null = null;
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
    if (this.globeView.camera.position.length() <= SYSTEM_SCALE.vendorMaxDistance) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const px = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 800 : 1);
    this.globeView.zoomBy(Math.exp(Math.max(-200, Math.min(200, px)) * SYSTEM_SCALE.wheelFar));
  };

  constructor(globeView: GlobeView, options: SystemLayerOptions) {
    this.globeView = globeView;
    this.container = options.container;
    this.root.add(this.starGroup, this.orbitGroup, this.bodyGroup);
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

  setModel(model: SystemModel, activeBodyId: string = model.homeworldId): void {
    this.clearContent();
    this.model = model;
    this.activeBodyId = activeBodyId;

    const active =
      model.bodies.find(body => body.id === activeBodyId) ?? model.bodies.find(body => body.kind === "planet");
    if (!active) return;
    const parent = active.parentId ? (model.bodies.find(body => body.id === active.parentId) ?? null) : null;
    const anchor = parent ?? active;

    const starRadius = starSceneRadius(model.star?.primary.mass ?? 1);
    const starOffset = starOffsetForAnchor(orbitSceneRadius(anchor.orbit.semiMajorAxisAU), anchor.orbit.eccentricity);
    this.starPosition.set(starOffset.x, 0, starOffset.z);

    this.buildStar(model, starRadius);
    this.buildHabitableZone(model);
    this.buildOrbits(model, parent ? new Set([parent.id]) : new Set());
    this.buildBodies(model, active, parent);
    this.aimLights(0);
    if (this.globeView.camera.position.length() <= SYSTEM_SCALE.tierIn) this.captureHome(true);
  }

  clear(): void {
    this.clearContent();
    this.model = null;
    this.activeBodyId = null;
    if (this.sun) {
      this.sun.position.copy(this.sunHome);
      this.sunTarget?.position.set(0, 0, 0);
    }
    if (this.ambient) this.ambient.intensity = this.ambientHome;
    this.flight = null;
  }

  setToggles(patch: Partial<SystemToggles>): void {
    this.toggles = { ...this.toggles, ...patch };
    this.orbitGroup.visible = this.toggles.orbits;
    for (const label of this.labels.values()) {
      if (!this.toggles.labels) label.element.style.display = "none";
    }
  }

  /** The sibling under the pointer, if the system tier is showing. */
  pick(clientX: number, clientY: number): CelestialBody | null {
    if (!this.model || !this.bodyGroup.visible) return null;
    const rect = this.globeView.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.globeView.camera);
    const hit = this.raycaster.intersectObjects(this.bodyGroup.children, false)[0];
    const bodyId = hit?.object.userData.bodyId as string | undefined;
    return bodyId ? (this.model.bodies.find(body => body.id === bodyId) ?? null) : null;
  }

  /** Swap in a baked preview texture (the placeholder colour stays for un-surveyed bodies). */
  setBodyTexture(bodyId: string, canvas: HTMLCanvasElement): void {
    const mesh = this.bodyMeshes.get(bodyId);
    if (!mesh) return;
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
    return Boolean(mesh && (mesh.material as THREE.MeshPhongMaterial).map);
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
    this.captureHome(this.globeView.camera.position.length() <= SYSTEM_SCALE.tierIn);
    const starDirection: [number, number, number] = [this.starPosition.x, this.starPosition.y, this.starPosition.z];
    const target = framingDirection(starDirection);
    this.startFlight(new THREE.Vector3(target[0], target[1], target[2]), framingDistance(anchor.orbit.semiMajorAxisAU));
  }

  flyIn(): void {
    const home = this.home ?? {
      direction: this.globeView.camera.position.clone().normalize(),
      distance: SYSTEM_SCALE.homeDistance
    };
    this.startFlight(home.direction, home.distance);
  }

  /** Per frame, before the vendor renders: tiers, lights, labels, the flight. */
  update(): void {
    if (!this.model || this.disposed) return;
    if (this.flight) this.stepFlight();

    const distance = this.globeView.camera.position.length();
    const mix = systemTierMix(distance);
    this.root.visible = mix > 0.001;
    this.starGroup.visible = mix > 0.004;
    this.bodyGroup.visible = mix > 0.02;
    this.orbitGroup.visible = this.toggles.orbits && mix > 0.01;

    for (const orbit of this.orbitMaterials) {
      (orbit.material as THREE.LineBasicMaterial).opacity = orbit.base * mix;
    }
    if (this.habitableZone) {
      (this.habitableZone.material as THREE.MeshBasicMaterial).opacity = 0.05 * mix;
      this.habitableZone.visible = this.toggles.habitableZone && mix > 0.01;
    }
    if (this.starLight) {
      this.starLight.intensity = 2.4 * mix;
      this.starLight.visible = mix > 0.01;
    }
    this.aimLights(mix);
    this.updateLabels(mix);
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
    mesh.position.copy(this.starPosition);
    this.starGroup.add(mesh);
    this.track(mesh);

    const glowCanvas = createGlowTexture();
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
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
    glow.position.copy(this.starPosition);
    glow.scale.setScalar(radius * 7);
    this.starGroup.add(glow);
    this.track(glow);

    this.starLight = new THREE.PointLight(new THREE.Color(color), 0, 0, 0);
    this.starLight.position.copy(this.starPosition);
    this.root.add(this.starLight);

    const name = model.star?.primary.name || model.name || "Primary";
    const spectral = model.star?.primary.spectral ?? "G";
    this.addLabel("star", `${name} · ${spectral}`, this.starPosition, color);
  }

  private buildHabitableZone(model: SystemModel): void {
    const luminosity = model.star?.primary.luminosity;
    if (!luminosity || luminosity <= 0) return;
    const inner = orbitSceneRadius(0.95 * Math.sqrt(luminosity));
    const outer = orbitSceneRadius(1.37 * Math.sqrt(luminosity));
    if (outer <= inner) return;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 128, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38f8b0,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(this.starPosition);
    this.orbitGroup.add(mesh);
    this.habitableZone = mesh;
    this.track(mesh);
  }

  private buildOrbits(model: SystemModel, excluded: Set<string>): void {
    for (const body of model.bodies) {
      if (body.kind !== "planet" || excluded.has(body.id)) continue;
      const radius = orbitSceneRadius(body.orbit.semiMajorAxisAU);
      const points: THREE.Vector3[] = [];
      for (let step = 0; step < ORBIT_SEGMENTS; step++) {
        const angle = (step / ORBIT_SEGMENTS) * Math.PI * 2;
        const point = orbitPoint(radius, body.orbit.eccentricity, angle);
        points.push(new THREE.Vector3(this.starPosition.x + point.x, 0, this.starPosition.z + point.z));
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
      this.orbitMaterials.push({ material, base: body.id === this.activeBodyId ? 0.5 : 0.26 });
    }
  }

  private buildBodies(model: SystemModel, active: CelestialBody, parent: CelestialBody | null): void {
    for (const body of model.bodies) {
      if (body.kind !== "planet" || body.id === active.id) continue;
      if (parent && body.id === parent.id) {
        this.buildBody(body, new THREE.Vector3(4, 0, 0));
        continue;
      }
      const radius = orbitSceneRadius(body.orbit.semiMajorAxisAU);
      const point = orbitPoint(radius, body.orbit.eccentricity, body.orbit.angleRad);
      const position = new THREE.Vector3(this.starPosition.x + point.x, 0, this.starPosition.z + point.z);
      if (position.length() < 1.8) position.setLength(1.8);
      this.buildBody(body, position);
    }
  }

  private buildBody(body: CelestialBody, position: THREE.Vector3): void {
    const radius = bodySceneRadius(bodyRadiusEarth(body));
    const geometry = new THREE.SphereGeometry(radius, 48, 32);
    const isGiant =
      body.archetype === "gas_giant" || (body.astro.kind === "planet" && body.astro.subtype === "Neptune-like");
    const material = isGiant
      ? createGasGiantMaterial({
          bodyId: body.id,
          variant: body.astro.kind === "planet" && body.astro.subtype === "Neptune-like" ? "ice" : "giant",
          starPosition: this.starPosition
        })
      : new THREE.MeshPhongMaterial({
          color: bodySwatchColor(body),
          shininess: 4,
          specular: new THREE.Color(0x111111)
        });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.userData.bodyId = body.id;
    this.bodyGroup.add(mesh);
    this.bodyMeshes.set(body.id, mesh);
    this.track(mesh);

    if (hasRings(body) && isGiant) {
      const ring = this.createRing(body.id, radius);
      mesh.add(ring);
      this.track(ring);
    }
    this.addLabel(body.id, body.name, position, bodySwatchColor(body));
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

  private addLabel(id: string, text: string, position: THREE.Vector3, color: string): void {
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
    this.labels.set(id, { element, position: position.clone() });
  }

  private updateLabels(mix: number): void {
    const canvas = this.globeView.canvas;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const camera = this.globeView.camera;
    camera.updateMatrixWorld();
    for (const label of this.labels.values()) {
      const { element, position } = label;
      if (!this.toggles.labels || mix < 0.06) {
        element.style.display = "none";
        continue;
      }
      this.proj.copy(position).project(camera);
      if (this.proj.z > 1) {
        element.style.display = "none";
        continue;
      }
      const x = (this.proj.x * 0.5 + 0.5) * width;
      const y = (-this.proj.y * 0.5 + 0.5) * height;
      if (x < -60 || x > width + 60 || y < -20 || y > height + 20) {
        element.style.display = "none";
        continue;
      }
      element.style.display = "block";
      element.style.left = `${x.toFixed(1)}px`;
      element.style.top = `${y.toFixed(1)}px`;
      element.style.opacity = String(Math.min(1, mix * 1.4));
    }
  }

  private aimLights(mix: number): void {
    if (this.sun) {
      const camera = this.globeView.camera;
      camera.updateMatrixWorld();
      const starLocal = camera.worldToLocal(this.starPosition.clone());
      const planetLocal = camera.worldToLocal(new THREE.Vector3(0, 0, 0));
      this.sun.position.copy(this.sunHome).lerp(starLocal, mix);
      this.sunTarget?.position.set(0, 0, 0).lerp(planetLocal, mix);
    }
    if (this.ambient) this.ambient.intensity = this.ambientHome + (0.9 - this.ambientHome) * mix;
  }

  // ── camera flight ───────────────────────────────────────────────────────────

  private captureHome(force = false): void {
    if (this.home && !force) return;
    const position = this.globeView.camera.position;
    this.home = { direction: position.clone().normalize(), distance: position.length() };
  }

  private startFlight(direction: THREE.Vector3, distance: number): void {
    const camera = this.globeView.camera;
    const fromDirection = camera.position.clone().normalize();
    const from = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fromDirection);
    const to = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    this.autoRotateBeforeFlight = this.globeView.controls.autoRotate;
    this.globeView.controls.autoRotate = false;
    this.flight = {
      from,
      to,
      fromDistance: Math.max(1.4, camera.position.length()),
      toDistance: distance,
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
    this.globeView.camera.position.copy(direction).multiplyScalar(distance);
    this.globeView.zoomTo = distance;
    if (t >= 1) {
      this.flight = null;
      this.globeView.controls.autoRotate = this.autoRotateBeforeFlight;
    }
  }

  // ── teardown ────────────────────────────────────────────────────────────────

  private clearContent(): void {
    for (const label of this.labels.values()) label.element.remove();
    this.labels.clear();
    this.bodyMeshes.clear();
    this.orbitMaterials.length = 0;
    this.habitableZone = null;
    if (this.starLight) {
      this.root.remove(this.starLight);
      this.starLight.dispose();
      this.starLight = null;
    }
    for (const group of [this.starGroup, this.orbitGroup, this.bodyGroup]) {
      while (group.children.length) group.remove(group.children[0]!);
    }
    for (const dispose of this.disposables.splice(0)) dispose();
  }

  private track(object: THREE.Object3D): void {
    this.disposables.push(() => {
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
