/** The system's compressed scene scale: orbits, bodies, the star, and the camera distance that frames it. */
export const SYSTEM_SCALE = {
  /** scene units of a 1 AU orbit */
  refAU: 1,
  refUnits: 20,
  /** the log curve's sharpness: a higher value spreads the inner system more */
  curve: 3,
  /** the star's scene radius at one solar mass */
  starRadius: 3.2,
  minBodyRadius: 0.45,
  maxBodyRadius: 2.2,
  /** the wheel's step beyond the planet tier */
  wheelNear: 0.0015,
  wheelFar: 0.004,
  /** camera distance where the system starts to show, and where it is fully on */
  tierIn: 6,
  tierOut: 14,
  /** the camera's limit and the far plane while a system exists */
  maxDistance: 130,
  farPlane: 400,
  /** framing distance: a multiple of the active body's orbit, clamped */
  framingFactor: 2.2,
  framingMin: 24,
  framingMax: 110
} as const;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Compressed orbital radius in scene units (monotonic; 1 AU → refUnits). */
export function orbitSceneRadius(au: number): number {
  const { refUnits, curve } = SYSTEM_SCALE;
  return (refUnits * Math.log1p(curve * Math.max(0, au))) / Math.log1p(curve);
}

/** A body's drawn radius, from its size in Earth radii (the anchored globe is 1). */
export function bodySceneRadius(earthRadii: number): number {
  return clamp(Math.sqrt(Math.max(0, earthRadii)), SYSTEM_SCALE.minBodyRadius, SYSTEM_SCALE.maxBodyRadius);
}

/** The star's drawn radius, from its mass in solar masses. */
export function starSceneRadius(massSolar: number): number {
  return clamp(SYSTEM_SCALE.starRadius * Math.sqrt(Math.max(0.08, massSolar)), 1.6, 5.5);
}

/** 0 at the planet tier, 1 in the system tier, smooth between. */
export function systemTierMix(cameraDistance: number): number {
  const t = clamp((cameraDistance - SYSTEM_SCALE.tierIn) / (SYSTEM_SCALE.tierOut - SYSTEM_SCALE.tierIn), 0, 1);
  return t * t * (3 - 2 * t);
}

/** The camera distance that frames the whole system around a body on the given orbit. */
export function framingDistance(activeOrbitAU: number): number {
  return clamp(
    SYSTEM_SCALE.framingFactor * orbitSceneRadius(activeOrbitAU),
    SYSTEM_SCALE.framingMin,
    SYSTEM_SCALE.framingMax
  );
}
