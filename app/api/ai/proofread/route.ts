import { z } from "zod";

import { aiErrorResponse, guardAiRequest } from "@/lib/api-guard";
import { PROOFREAD_MAX_CHARS, proofreadTexts } from "@/lib/ai-tasks";

/**
 * Studio'daki "Yazımı düzelt" aksiyonunun çağırdığı uç nokta. Düz metin
 * dizisi alır, aynı sırada düzeltilmiş dizi döndürür; neyin değiştiğini ve
 * nereye yazılacağını Studio tarafı belirler (`sanity/lib/proofread-fields.ts`).
 */

export const runtime = "nodejs";

const requestSchema = z.object({
  texts: z.array(z.string()).min(1).max(500),
});

export async function POST(request: Request) {
  const blocked = guardAiRequest(request);
  if (blocked) return blocked;

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const { texts } = parsed.data;

  const totalChars = texts.reduce((sum, text) => sum + text.length, 0);
  if (totalChars > PROOFREAD_MAX_CHARS) {
    return Response.json({ error: `Metin çok uzun (${totalChars} karakter).` }, { status: 413 });
  }

  try {
    return Response.json({ texts: await proofreadTexts(texts) });
  } catch (error) {
    return aiErrorResponse(error, "Yazım düzeltme");
  }
}
