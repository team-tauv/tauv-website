import { z } from "zod";

import { aiErrorResponse, guardAiRequest } from "@/lib/api-guard";
import { SUGGEST_MAX_CHARS, SUGGEST_TASKS, suggestText } from "@/lib/ai-tasks";

/**
 * Studio'daki alan önerisi düğmelerinin çağırdığı uç nokta (haber özeti, SEO
 * açıklaması, görsel alternatif metni). Yalnızca bu sabit görevleri kabul
 * eder; serbest istem gönderilemez.
 */

export const runtime = "nodejs";

const requestSchema = z.object({
  task: z.enum(SUGGEST_TASKS),
  title: z.string().max(300).optional(),
  content: z.string().max(SUGGEST_MAX_CHARS).optional(),
  imageUrl: z.string().url().optional(),
});

export async function POST(request: Request) {
  const blocked = guardAiRequest(request);
  if (blocked) return blocked;

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  try {
    return Response.json({ text: await suggestText(parsed.data) });
  } catch (error) {
    return aiErrorResponse(error, "Öneri");
  }
}
