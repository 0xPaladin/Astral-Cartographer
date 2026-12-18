// Per-burg registry for resolved system development effects. See docs/plans/development-economy.md.
import { EMPTY_DEVELOPMENT_EFFECTS, type SystemDevelopmentEffects } from "@/model/system/development-effects";

const byBurg = new Map<number, SystemDevelopmentEffects>();
let version = 0;

export const DevelopmentEffects = {
  get revision(): number {
    return version;
  },

  clear(): void {
    byBurg.clear();
    version++;
  },

  set(burgId: number, summary: SystemDevelopmentEffects): void {
    byBurg.set(burgId, summary);
    version++;
  },

  forBurg(burgId: number): SystemDevelopmentEffects {
    return byBurg.get(burgId) ?? EMPTY_DEVELOPMENT_EFFECTS;
  },

  entries(): Array<[number, SystemDevelopmentEffects]> {
    return [...byBurg.entries()];
  }
};
