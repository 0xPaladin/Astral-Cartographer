import { z } from "zod";

/** The model singletons whose validated setters the journal can replay. */
export const EDIT_JOURNAL_MODELS = [
  "States",
  "Provinces",
  "Burgs",
  "Cultures",
  "Religions",
  "Biomes",
  "Zones",
  "Routes",
  "Features",
  "Markers",
  "AddedLabels"
] as const;

const JournalArgSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** One replayable model edit: the singleton, its method and the primitive arguments. */
export const EditJournalEntrySchema = z.object({
  model: z.enum(EDIT_JOURNAL_MODELS),
  method: z.string().min(1),
  args: z.array(JournalArgSchema).max(8)
});
export type EditJournalEntry = z.infer<typeof EditJournalEntrySchema>;
export type JournalModel = (typeof EDIT_JOURNAL_MODELS)[number];
