import { z } from "zod";

import { aiErrorResponse, guardAiRequest } from "@/lib/api-guard";
import { locales } from "@/lib/locales";
import { MAX_CHARS, translateTexts } from "@/lib/translate";

/**
 * Studio'daki "Eksik çevirileri doldur" aksiyonunun çağırdığı uç nokta.
 * Yalnızca düz metin alır, düz metin döndürür — hangi alanın nereye yazılacağı
 * Studio tarafının işi (`sanity/lib/translate-fields.ts`).
 *
 * Erişim kontrolü ve hız sınırı: `lib/api-guard.ts`.
 */

export const runtime = "nodejs";

const requestSchema = z.object({
  texts: z.array(z.string()).min(1).max(500),
  target: z.enum(locales),
});

export async function POST(request: Request) {
  const blocked = guardAiRequest(request);
  if (blocked) return blocked;

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const { texts, target } = parsed.data;

  const totalChars = texts.reduce((sum, text) => sum + text.length, 0);
  if (totalChars > MAX_CHARS) {
    return Response.json(
      { error: `Metin çok uzun (${totalChars} karakter). Dokümanı bölerek çevirin.` },
      { status: 413 },
    );
  }

  try {
    return Response.json({ texts: await translateTexts(texts, target) });
  } catch (error) {
    return aiErrorResponse(error, "Çeviri");
  }
}
