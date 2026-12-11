// Living World preset orchestration. Phase 5: the seasonal tick is a named, toggleable step list.

export interface LivingPresetStep {
  id: string;
  label: string;
  enabled: boolean;
}

export interface LivingPreset {
  id: string;
  title: string;
  steps: LivingPresetStep[];
}

export const LIVING_CLASSIC_STEPS: readonly LivingPresetStep[] = [
  { id: "calendar", label: "Calendar & season", enabled: true },
  { id: "background.sync", label: "Sync world", enabled: true },
  { id: "background.spring", label: "Spring rulers, fiscal and snapshots", enabled: true },
  { id: "background.factions", label: "Faction empire", enabled: true },
  { id: "background.development", label: "Development diffusion", enabled: true },
  { id: "background.provinces", label: "Provinces", enabled: true },
  { id: "background.trouble", label: "Trouble lines", enabled: true },
  { id: "background.subversion", label: "Subversion lines", enabled: true },
  { id: "background.economy", label: "Economy", enabled: true },
  { id: "background.stash", label: "State stash", enabled: true },
  { id: "background.diplomacy", label: "Diplomacy timers", enabled: true },
  { id: "background.armies", label: "Armies", enabled: true },
  { id: "background.mobile", label: "Mobile burgs", enabled: true },
  { id: "background.timers", label: "Passive timers", enabled: true },
  { id: "rebellions", label: "Rebellions", enabled: true },
  { id: "schemes", label: "Villain schemes", enabled: true },
  { id: "notable", label: "Notable beats", enabled: true },
  { id: "trouble", label: "Trouble sync", enabled: true },
  { id: "eschaton", label: "Eschaton clock", enabled: true },
  { id: "plan", label: "Plan next season", enabled: true }
];

export const LIVING_CLASSIC_PRESET: LivingPreset = {
  id: "living/classic",
  title: "Living World (Classic)",
  steps: LIVING_CLASSIC_STEPS.map(step => ({ ...step }))
};

let activePreset: LivingPreset = LIVING_CLASSIC_PRESET;

export function getLivingPreset(): LivingPreset {
  return activePreset;
}

export function setLivingPreset(preset: LivingPreset): void {
  activePreset = preset;
}

export function resetLivingPreset(): void {
  activePreset = LIVING_CLASSIC_PRESET;
}

export function livingCapabilityId(stepId: string): string {
  return `living.phase.${stepId}`;
}

export function livingPackageIdForStep(stepId: string): string {
  return `living/${stepId.replace(/\./g, "-")}`;
}

export function livingStepIdFromPackage(packageId: string): string | undefined {
  return LIVING_CLASSIC_STEPS.find(step => livingPackageIdForStep(step.id) === packageId)?.id;
}
