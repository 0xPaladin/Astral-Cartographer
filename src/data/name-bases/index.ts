import type { NameBaseEntry, ShippedNameBase, WrittenNameBase } from "@/types/names";
import { capitalize } from "@/utils/string-utils";

/** The shipped bases the Phase 0 spike loads; Phase 2 grows this to the full set */
const IDS = ["english", "ruthenian"];

/** A shipped base is called by its id: `ruthenian` is Ruthenian */
const entryOf = (id: string) => ({ id, name: id.split("-").map(capitalize).join(" ") });

export const NAME_BASES: NameBaseEntry[] = IDS.map(entryOf);

type BaseModule = Record<string, WrittenNameBase>;
const files = import.meta.glob<BaseModule>(["./*.ts", "!./index.ts"]);

/** A shipped base in its written form */
export async function readNameBase(id: string): Promise<ShippedNameBase> {
  const load = files[`./${id}.ts`];
  if (!load) throw new Error(`Name base ${id} is not shipped`);
  const [base] = Object.values(await load()); // a file exports its base alone
  return { ...entryOf(id), ...base };
}
