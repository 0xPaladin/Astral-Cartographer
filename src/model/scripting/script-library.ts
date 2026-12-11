import { BUILTIN_SCRIPTS } from "@/data/scripts/builtin-scripts";
import { ScriptPackageSchema } from "@/model/scripting/script-schema";
import { LocalDB } from "@/services/local-db";
import type { ScriptPackage } from "@/types/scripting";

const USER_LIBRARY_KEY = "astral-scripts:library";

export class ScriptLibrary {
  constructor(private readonly builtins: readonly ScriptPackage[] = BUILTIN_SCRIPTS) {}

  listBuiltins(): readonly ScriptPackage[] {
    return this.builtins;
  }

  async listUser(): Promise<ScriptPackage[]> {
    if (!LocalDB.isSupported()) return [];
    const raw = await LocalDB.get<unknown>(USER_LIBRARY_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(item => {
      const parsed = ScriptPackageSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  }

  async get(id: string): Promise<ScriptPackage | undefined> {
    const builtin = this.builtins.find(pkg => pkg.meta.id === id);
    if (builtin) return builtin;
    return (await this.listUser()).find(pkg => pkg.meta.id === id);
  }

  async save(pkg: ScriptPackage): Promise<ScriptPackage> {
    const next = ScriptPackageSchema.parse({
      ...pkg,
      meta: { ...pkg.meta, builtin: false }
    });
    const user = await this.listUser();
    const updated = [next, ...user.filter(entry => entry.meta.id !== next.meta.id)];
    if (LocalDB.isSupported()) await LocalDB.set(USER_LIBRARY_KEY, updated);
    return next;
  }

  async remove(id: string): Promise<boolean> {
    if (this.builtins.some(pkg => pkg.meta.id === id)) return false;
    const user = await this.listUser();
    const updated = user.filter(pkg => pkg.meta.id !== id);
    if (updated.length === user.length) return false;
    if (LocalDB.isSupported()) await LocalDB.set(USER_LIBRARY_KEY, updated);
    return true;
  }

  async clearUser(): Promise<void> {
    if (LocalDB.isSupported()) await LocalDB.remove(USER_LIBRARY_KEY);
  }

  /** Synchronous lookup for the runner once the user library is loaded. */
  resolve(user: readonly ScriptPackage[] = []): (id: string) => ScriptPackage | undefined {
    const map = new Map<string, ScriptPackage>();
    for (const pkg of [...this.builtins, ...user]) map.set(pkg.meta.id, pkg);
    return id => map.get(id);
  }
}
