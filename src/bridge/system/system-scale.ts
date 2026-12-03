/** The system's compressed scene scale: orbits, bodies, the star, and the camera distance that frames it. */
export const SYSTEM_SCALE = {
  /** scene units of a 1 AU orbit */
  refAU: 1,
  refUnits: 20,
  /** the log curve's sharpness: a higher value spreads the inner system more */
  curve: 3,
  /** the star's scene radius at one solar mass */
  starRadius: 3.2,
  minBodyRadius: 0.4,
  maxBodyRadius: 1.5,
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
  framingMax: 110,
  /** the vendor's own globe zoom limit; the system tier begins beyond it */
  vendorMaxDistance: 8,
  /** how far off the view axis the framing camera puts the star, and how far it tilts up */
  framingOffsetRad: 0.6,
  framingTilt: 0.22,
  /** the vendor's home camera distance, where a return ends */
  homeDistance: 3.32,
  /** the moons neighbourhood: orbit radii, and the camera band where it shows */
  moonInnerRadius: 2.4,
  moonStep: 1.05,
  moonTierIn: 3.5,
  moonTierInFull: 5,
  moonTierOut: 7,
  moonTierOutFull: 10,
  /** the time scrub: years, years per second of motion, and how often the layer reports it back */
  timeMaxYears: 100,
  timeSpeedYearsPerSecond: 0.15,
  timeReportMs: 400,
  /** flight time of the zoom-out and the return */
  flightMs: 1200
} as const;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Compressed orbital radius in scene units (monotonic; 1 AU → refUnits). */
export function orbitSceneRadius(au: number): number {
  const { refUnits, curve } = SYSTEM_SCALE;
  return (refUnits * Math.log1p(curve * Math.max(0, au))) / Math.log1p(curve);
}

/** A body's drawn radius, from its size in Earth radii: giants are compressed so orbits stay readable. */
export function bodySceneRadius(earthRadii: number): number {
  return clamp(0.9 * Math.max(0, earthRadii) ** 0.4, SYSTEM_SCALE.minBodyRadius, SYSTEM_SCALE.maxBodyRadius);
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

/** A point on an orbit ellipse with the star at its focus; x and z are the ecliptic plane. */
export function orbitPoint(radius: number, eccentricity: number, angle: number): { x: number; z: number } {
  const r = (radius * (1 - eccentricity * eccentricity)) / (1 + eccentricity * Math.cos(angle));
  return { x: r * Math.cos(angle), z: r * Math.sin(angle) };
}

/**
 * Where the star sits relative to the anchored body: opposite that body's own place on its orbit, so
 * the body's ring passes through the origin. |offset| equals the ring radius.
 */
export function starOffsetForAnchor(radius: number, eccentricity: number): { x: number; z: number } {
  const angle = Math.acos(clamp(-eccentricity, -1, 1));
  const point = orbitPoint(radius, eccentricity, angle);
  return { x: -point.x, z: -point.z };
}

/** A full orbit in years from a period in days (a tiny floor keeps the logarithm finite). */
export function orbitPeriodYears(periodDays: number | undefined): number {
  return Math.max(1e-4, (periodDays ?? 365.25) / 365.25);
}

/** A body's orbital angle at a time in years. */
export function orbitAngle(angle0: number, periodDays: number | undefined, years: number): number {
  return angle0 + (2 * Math.PI * years) / orbitPeriodYears(periodDays);
}

/** The compressed radius of a moon's neighbourhood orbit (moons are not drawn to scale). */
export function moonNeighbourhoodRadius(index: number): number {
  return SYSTEM_SCALE.moonInnerRadius + index * SYSTEM_SCALE.moonStep;
}

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 1 in the moons neighbourhood band, 0 at the planet and in the system tier. */
export function moonTierMix(cameraDistance: number): number {
  const entering = smoothstep(SYSTEM_SCALE.moonTierIn, SYSTEM_SCALE.moonTierInFull, cameraDistance);
  const leaving = smoothstep(SYSTEM_SCALE.moonTierOut, SYSTEM_SCALE.moonTierOutFull, cameraDistance);
  return entering * (1 - leaving);
}

/** A camera direction that looks at the anchored planet with the star behind-left of it. */
export function framingDirection(starDirection: readonly [number, number, number]): [number, number, number] {
  const [sx, sy, sz] = starDirection;
  const len = Math.hypot(sx, sy, sz) || 1;
  // opposite the star, then turned about the ecliptic normal and lifted
  const bx = -sx / len;
  const bz = -sz / len;
  const cos = Math.cos(SYSTEM_SCALE.framingOffsetRad);
  const sin = Math.sin(SYSTEM_SCALE.framingOffsetRad);
  const x = bx * cos - bz * sin;
  const z = bx * sin + bz * cos;
  const y = SYSTEM_SCALE.framingTilt;
  const norm = Math.hypot(x, y, z) || 1;
  return [x / norm, y / norm, z / norm];
}
