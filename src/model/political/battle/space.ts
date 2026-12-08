import type { Battalion, Battle } from "./battle";

/** Space battle rules. Phase 0 keeps the hooks; shields, salvoes and heat land in later phases. */
class SpaceCombatModule {
  /** Whether a ship may fire this tick: reloading and overheating stop it in later phases. */
  canFire(): boolean {
    return true;
  }

  /** Hull damage left after point defence and shields; nothing is stopped yet. */
  soak(_battle: Battle, _battalion: Battalion, blows: number): number {
    return blows;
  }

  /** One tick of shield regeneration, cooling and reloading. */
  tick(_battle: Battle): void {}
}

export const SpaceCombat = new SpaceCombatModule();
