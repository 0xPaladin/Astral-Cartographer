export function wrapLonDeg(lonDeg: number): number {
  return ((((lonDeg + 180) % 360) + 360) % 360) - 180;
}

export function clampLatDeg(latDeg: number): number {
  return Math.max(-90, Math.min(90, latDeg));
}

/** Convert an FMG equirectangular map coordinate (x, y) to canonical Orogen (lon, lat) in degrees. */
export function fmgPointToLonLat(
  x: number,
  y: number,
  width: number,
  height: number,
  antimeridianLon: number
): [lonDeg: number, latDeg: number] {
  const fx = x / Math.max(1, width);
  const fy = y / Math.max(1, height);
  const lonDeg = wrapLonDeg(antimeridianLon + fx * 360);
  const latDeg = clampLatDeg(90 - fy * 180);
  return [lonDeg, latDeg];
}

/** Convert canonical Orogen (lon, lat) in degrees to FMG equirectangular map coordinates (x, y). */
export function lonLatToFmgPoint(
  lonDeg: number,
  latDeg: number,
  width: number,
  height: number,
  antimeridianLon: number
): [x: number, y: number] {
  const relLon = (((lonDeg - antimeridianLon) % 360) + 360) % 360;
  const x = (relLon / 360) * width;
  const y = ((90 - clampLatDeg(latDeg)) / 180) * height;
  return [x, y];
}

/** Bilinear sample over a canonical [-180, +180) equirectangular array with horizontal wrap-around. */
export function sampleEquirectBilinear(
  arr: ArrayLike<number>,
  w: number,
  h: number,
  lonDeg: number,
  latDeg: number
): number {
  const px = ((wrapLonDeg(lonDeg) + 180) / 360) * w - 0.5;
  const py = Math.max(0, Math.min(h - 1, ((90 - clampLatDeg(latDeg)) / 180) * h - 0.5));

  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;

  const cx0 = ((x0 % w) + w) % w;
  const cx1 = (cx0 + 1) % w;
  const cy0 = Math.max(0, Math.min(h - 1, y0));
  const cy1 = Math.max(0, Math.min(h - 1, y0 + 1));

  const v00 = arr[cy0 * w + cx0] ?? 0;
  const v10 = arr[cy0 * w + cx1] ?? 0;
  const v01 = arr[cy1 * w + cx0] ?? 0;
  const v11 = arr[cy1 * w + cx1] ?? 0;

  return v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) + v01 * (1 - fx) * fy + v11 * fx * fy;
}

/** Nearest-pixel sample over a canonical [-180, +180) equirectangular array. */
export function sampleEquirectNearest(
  arr: ArrayLike<number>,
  w: number,
  h: number,
  lonDeg: number,
  latDeg: number
): number {
  const px = Math.floor(((wrapLonDeg(lonDeg) + 180) / 360) * w);
  const py = Math.floor(((90 - clampLatDeg(latDeg)) / 180) * h);
  const cx = ((px % w) + w) % w;
  const cy = Math.max(0, Math.min(h - 1, py));
  return arr[cy * w + cx] ?? 0;
}

/** Map Orogen meters + water masks onto FMG's [0..100] height scale (SEA_LEVEL = 20). */
export function orogenElevationToFmgHeight(heightM: number, isOcean: boolean, waterKind: number): number {
  if (isOcean) {
    const depthKm = Math.max(0, -heightM / 1000);
    return Math.max(1, Math.min(19, Math.round(19 - Math.min(1, depthKm / 6) * 18)));
  }
  if (waterKind === 1 || waterKind === 2) {
    // Fresh and salt lakes sit just below SEA_LEVEL so FMG recognizes them as lake features.
    return 19;
  }
  const elevKm = Math.max(0, heightM / 1000);
  return Math.max(20, Math.min(100, Math.round(20 + Math.min(80, 18 * elevKm ** 0.68))));
}
