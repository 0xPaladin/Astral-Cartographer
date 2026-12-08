// @vitest-environment jsdom
import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createDefaultOrogenSpec } from "../orogen-spec";
import { SystemLayer } from "./system-layer";
import { addModelBelt, addModelStructure, adoptSystem } from "./system-model";

function makeFakeGlobeView(container: HTMLElement) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  camera.position.set(0, 0.9, 3.32);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  camera.add(sun, sun.target);
  scene.add(camera);
  scene.add(new THREE.AmbientLight(0xffffff, 3.5));

  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial());
  scene.add(globe);

  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  Object.defineProperty(canvas, "clientWidth", { value: 800 });
  Object.defineProperty(canvas, "clientHeight", { value: 600 });
  container.appendChild(canvas);

  return {
    canvas,
    scene,
    camera,
    globe,
    zoomTo: 3.32,
    controls: {
      enabled: true,
      enableDamping: true,
      autoRotate: false,
      autoRotateSpeed: 0.25,
      minDistance: 1.4,
      maxDistance: 130,
      target: new THREE.Vector3(),
      update: () => false
    },
    zoomBy(k: number) {
      this.zoomTo = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, this.zoomTo * k));
    }
  };
}

describe("SystemLayer orrery visibility & zoom behavior", () => {
  beforeAll(() => {
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () =>
        ({
          createRadialGradient: () => ({ addColorStop: () => {} }),
          createLinearGradient: () => ({ addColorStop: () => {} }),
          fillRect: () => {},
          clearRect: () => {},
          drawImage: () => {},
          beginPath: () => {},
          arc: () => {},
          fill: () => {},
          stroke: () => {},
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1
        }) as unknown as CanvasRenderingContext2D
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  });

  function findModelWithMultiMoonPlanet() {
    for (let i = 0; i < 40; i++) {
      const model = adoptSystem({
        kind: "orogen",
        spec: createDefaultOrogenSpec(`orrery-vis-${i}`)
      });
      const withMoons = model.bodies.find(
        b => b.kind === "planet" && b.id !== model.homeworldId && b.astro.kind === "planet" && b.astro.moons.length > 0
      );
      const otherPlanet = model.bodies.find(
        b => b.kind === "planet" && b.id !== model.homeworldId && b.id !== withMoons?.id
      );
      if (withMoons && otherPlanet) return { model, withMoons, otherPlanet };
    }
    throw new Error("No multi-planet system with moons found");
  }

  it("hides moons on entry, isolates selected planet + sun + its moons, and restores system on wheel zoom-out", () => {
    const container = document.createElement("div");
    const globeView = makeFakeGlobeView(container);
    const layer = new SystemLayer(globeView as never, { container });
    const { model, withMoons, otherPlanet } = findModelWithMultiMoonPlanet();

    layer.setModel(model, model.homeworldId);
    layer.flyOut();
    // Complete fly-out to full system distance
    globeView.camera.position.set(0, 12, 50);
    (layer as unknown as { flight: unknown }).flight = null;
    layer.update();

    const priv = layer as unknown as {
      moonGroup: THREE.Group;
      starGroup: THREE.Group;
      bodyGroup: THREE.Group;
      orbitGroup: THREE.Group;
      planetMeshes: Map<string, THREE.Mesh>;
    };

    // 1. Entry view: Sun + all planets + orbits visible, moons hidden
    expect(priv.starGroup.visible).toBe(true);
    expect(priv.bodyGroup.visible).toBe(true);
    expect(priv.orbitGroup.visible).toBe(true);
    expect(priv.moonGroup.visible).toBe(false);
    expect(globeView.globe.visible).toBe(true);
    expect(priv.planetMeshes.get(withMoons.id)?.visible).toBe(true);
    expect(priv.planetMeshes.get(otherPlanet.id)?.visible).toBe(true);

    // 2. Selecting a planet reveals its moons, keeps the sun, and hides every other planet
    layer.focusBody(withMoons.id);
    layer.update();

    expect(priv.starGroup.visible).toBe(true);
    expect(priv.orbitGroup.visible).toBe(false);
    expect(priv.moonGroup.visible).toBe(true);
    expect(priv.moonGroup.children.length).toBeGreaterThan(0);
    expect(priv.planetMeshes.get(withMoons.id)?.visible).toBe(true);
    expect(priv.planetMeshes.get(otherPlanet.id)?.visible).toBe(false);
    expect(globeView.globe.visible).toBe(false);

    // Hidden planets cannot be picked while focused
    (layer as unknown as { flight: unknown }).flight = null;
    const hiddenWorldPos = new THREE.Vector3();
    priv.planetMeshes.get(otherPlanet.id)!.getWorldPosition(hiddenWorldPos);
    globeView.camera.updateMatrixWorld();
    const projected = hiddenWorldPos.clone().project(globeView.camera);
    const hit = layer.pick((projected.x * 0.5 + 0.5) * 800, (-projected.y * 0.5 + 0.5) * 600);
    expect(hit?.id).not.toBe(otherPlanet.id);

    // 3. Zooming out via wheel makes moons disappear and the rest of the system reappear
    const distBefore = globeView.camera.position.distanceTo(globeView.controls.target);
    globeView.camera.position
      .copy(globeView.controls.target)
      .addScaledVector(
        globeView.camera.position.clone().sub(globeView.controls.target).normalize(),
        Math.max(distBefore, 10)
      );
    for (let i = 0; i < 20; i++) {
      container.dispatchEvent(new WheelEvent("wheel", { deltaY: 200, bubbles: true, cancelable: true }));
    }
    layer.update();

    expect(priv.moonGroup.visible).toBe(false);
    expect(priv.starGroup.visible).toBe(true);
    expect(priv.orbitGroup.visible).toBe(true);
    expect(globeView.globe.visible).toBe(true);
    expect(priv.planetMeshes.get(withMoons.id)?.visible).toBe(true);
    expect(priv.planetMeshes.get(otherPlanet.id)?.visible).toBe(true);

    layer.dispose();
  });

  it("retains baked moon textures set before focusBody builds the moon meshes", () => {
    const container = document.createElement("div");
    const globeView = makeFakeGlobeView(container);
    const layer = new SystemLayer(globeView as never, { container });
    const { model, withMoons } = findModelWithMultiMoonPlanet();

    layer.setModel(model, model.homeworldId);
    const moonBody = model.bodies.find(b => b.kind === "moon" && b.parentId === withMoons.id)!;
    expect(moonBody).toBeTruthy();

    const moonCanvas = document.createElement("canvas");
    moonCanvas.width = 64;
    moonCanvas.height = 32;
    layer.setBodyTexture(moonBody.id, moonCanvas);
    expect(layer.hasTexture(moonBody.id)).toBe(true);

    layer.focusBody(withMoons.id);
    const bodyMeshes = (layer as unknown as { bodyMeshes: Map<string, THREE.Mesh> }).bodyMeshes;
    const moonMesh = bodyMeshes.get(moonBody.id)!;
    expect(moonMesh).toBeTruthy();
    expect((moonMesh.material as THREE.MeshPhongMaterial).map).toBeTruthy();

    layer.dispose();
  });

  it("renders belts and non-planetoid structures in 3D and picks them via pickSystem", () => {
    const container = document.createElement("div");
    const globeView = makeFakeGlobeView(container);
    const layer = new SystemLayer(globeView as never, { container });
    const { model: base, withMoons } = findModelWithMultiMoonPlanet();

    let model = addModelBelt(base, {
      id: "belt-3d",
      name: "Orrery Belt",
      innerAU: 2.2,
      outerAU: 3.0,
      composition: "icy",
      density: "dense"
    });
    model = addModelStructure(model, {
      id: "orb-3d",
      kind: "orbital",
      name: "Orbital 3D",
      anchor: { type: "star", orbitAU: 1.3 }
    });
    model = addModelStructure(model, {
      id: "dys-3d",
      kind: "dyson",
      name: "Dyson 3D",
      anchor: { type: "star", orbitAU: 0.4 }
    });
    model = addModelStructure(model, {
      id: "st-3d",
      kind: "station",
      name: "Moonward Hub",
      anchor: { type: "body", parentId: withMoons.id, zone: "high" }
    });

    layer.setModel(model, model.homeworldId);
    globeView.camera.position.set(0, 12, 50);
    (layer as unknown as { flight: unknown }).flight = null;
    layer.update();

    const priv = layer as unknown as {
      beltGroup: THREE.Group;
      structureGroup: THREE.Group;
      moonGroup: THREE.Group;
      structureMeshes: Map<string, THREE.Object3D>;
    };

    expect(priv.beltGroup.visible).toBe(true);
    expect(priv.beltGroup.children.some(c => c.userData.beltId === "belt-3d")).toBe(true);
    expect(priv.structureGroup.visible).toBe(true);
    expect(priv.structureMeshes.get("orb-3d")).toBeTruthy();
    expect(priv.structureMeshes.get("dys-3d")).toBeTruthy();

    // Raycast-pick the orbital at its world position
    const orbPos = new THREE.Vector3();
    priv.structureMeshes.get("orb-3d")!.getWorldPosition(orbPos);
    globeView.camera.updateMatrixWorld();
    const proj = orbPos.clone().project(globeView.camera);
    const picked = layer.pickSystem((proj.x * 0.5 + 0.5) * 800, (-proj.y * 0.5 + 0.5) * 600);
    expect(picked?.kind).toBe("structure");
    if (picked?.kind === "structure") expect(picked.structure.id).toBe("orb-3d");

    // Focusing the host planet reveals the body-anchored station in moonGroup
    layer.focusBody(withMoons.id);
    layer.update();
    expect(priv.moonGroup.children.some(c => c.userData.structureId === "st-3d")).toBe(true);

    layer.dispose();
  });
});
