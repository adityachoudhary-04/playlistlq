import { z } from "zod";

const safeKey = (value: string) => !Object.hasOwn(Object.prototype, value) && value !== "prototype";
export const identifier = z.string().regex(/^[\w-]{1,256}$/).refine(safeKey);

// YouTube assigns occurrence IDs. Keep punctuation intact through lookup, storage and sharing.
export const itemId = z.string().min(1).max(512).refine(value =>
  [...value].every(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127) &&
  safeKey(value));
