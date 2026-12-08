import { z } from "zod";

export const guideInput = z.object({
  titles: z.array(z.string().trim().min(1).max(500)).max(80),
  transcript: z.string().trim().max(12000),
}).strict().refine(data => data.titles.length > 0 || data.transcript.length > 0);
const suggestions = z.array(z.object({
  suggestion: z.string().trim().min(1).max(600), evidence: z.string().trim().min(1).max(500),
})).max(8);
export const guideOutput = z.object({ topics:suggestions, prerequisites:suggestions, path:suggestions });
export type LearningGuide = z.infer<typeof guideOutput>;
export function groundedGuide(raw: unknown, input: z.infer<typeof guideInput>) {
  const parsed = guideOutput.safeParse(raw);
  if (!parsed.success) return null;
  const evidence = [...input.titles,input.transcript];
  return Object.values(parsed.data).flat().every(item => evidence.some(text => text.includes(item.evidence))) ? parsed.data : null;
}
