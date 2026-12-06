import { z } from "zod";

export const tagKey = (name: string) => name.trim().normalize("NFC").toLowerCase();
const target = z.object({
  threadId: z.string().min(1),
  name: z.string().trim().min(1).max(100).regex(/^[^\p{Cc}]+$/u),
});
const tag = z.object({ key: z.string(), name: z.string() });
const link = z.object({
  tag: z.string(), threadId: z.string(), title: z.string(), projectId: z.string(),
});
export type Tag = z.infer<typeof tag>;
export const contract = {
  setGrouping: { input: z.enum(["tags", "status"]), output: z.null() },
  library: {
    input: z.null(),
    output: z.object({ tags: z.array(tag), links: z.array(link), hasSidebar: z.boolean() }),
    tags: () => ["library"],
  },
  attach: { input: target, output: z.boolean() },
  detach: { input: target, output: z.boolean() },
};
