export type FactionEffectKind = "capacity" | "unrest" | "stability" | "access";

export interface FactionEffectLine {
  kind: FactionEffectKind;
  label: string;
  value: number;
}

/** One faction node's local effect on its host system and province. */
export interface FactionEffect {
  factionId: number;
  factionName: string;
  nodeKey: string;
  burgId?: number;
  provinceId?: number;
  cell: number;
  capacity: number;
  unrest: number;
  stability: number;
  access: number;
  lines: FactionEffectLine[];
}

const byBurg = new Map<number, FactionEffect[]>();
const byProvince = new Map<number, FactionEffect[]>();
let version = 0;

export const FactionEffects = {
  get revision(): number {
    return version;
  },

  clear(): void {
    byBurg.clear();
    byProvince.clear();
    version++;
  },

  set(effect: FactionEffect): void {
    if (effect.burgId) {
      const list = byBurg.get(effect.burgId) ?? [];
      list.push(effect);
      byBurg.set(effect.burgId, list);
    }
    if (effect.provinceId) {
      const list = byProvince.get(effect.provinceId) ?? [];
      list.push(effect);
      byProvince.set(effect.provinceId, list);
    }
    version++;
  },

  forBurg(burgId: number): FactionEffect[] {
    return byBurg.get(burgId) ?? [];
  },

  forProvince(provinceId: number): FactionEffect[] {
    return byProvince.get(provinceId) ?? [];
  },

  all(): FactionEffect[] {
    return [...byBurg.values()].flat();
  },

  capacityForBurg(burgId: number): number {
    return (byBurg.get(burgId) ?? []).reduce((sum, effect) => sum + effect.capacity, 0);
  },

  unrestForBurg(burgId: number): number {
    return (byBurg.get(burgId) ?? []).reduce((sum, effect) => sum + effect.unrest, 0);
  },

  accessForBurg(burgId: number): number {
    return (byBurg.get(burgId) ?? []).reduce((sum, effect) => sum + effect.access, 0);
  },

  stabilityForProvince(provinceId: number): number {
    return (byProvince.get(provinceId) ?? []).reduce((sum, effect) => sum + effect.stability, 0);
  }
};
