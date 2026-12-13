/**
 * Google AI Studio (Gemini) ile konuşan tek nokta. Çeviri, yazım düzeltme ve
 * öneri üretimi hepsi buradan geçer; sağlayıcı ya da model değişirse yalnızca
 * bu dosya değişir.
 *
 * Yalnızca sunucuda import edilmeli — API anahtarı tarayıcıya sızmasın.
 *
 * Aralık 2026 itibarıyla uyulan kurallar (ai.google.dev / aistudio.google.com):
 * - Model sabitlenir, `-latest` takma adı kullanılmaz: takma ad Google
 *   tarafından başka modele kaydırılıyor ve yeni modelin kabul etmediği
 *   ayarlar (ör. `thinkingLevel: "minimal"`) birden 400 döndürmeye başlıyor.
 * - `temperature` gönderilmez: Gemini 3.6 Flash ve sonrası örnekleme
 *   parametrelerini kaldırdı.
 * - `thinkingConfig` gönderilmez: geçerli düzeyler modele göre değişiyor;
 *   Flash-Lite zaten varsayılan olarak en düşük düzeyde düşünüyor.
 * - Şema `responseJsonSchema` ile, standart JSON Schema olarak verilir
 *   (eski `responseSchema` OpenAPI alt kümesi yerine).
 * - Yanıtta düşünce parçaları (`thought: true`) olabilir; ilk parça yanıt
 *   sayılmaz, düşünce olmayan parçalar birleştirilir.
 */

/**
 * Varsayılan: hızlı ve ucuz Flash-Lite. Google yeni projeler için bunu ya da
 * Gemini 4 Hydrogen'ı öneriyor; çeviri ve yazım düzeltme için Flash-Lite
 * yeterli. Model kapatıldığında `.env` içindeki GEMINI_MODEL ile kod
 * değişmeden geçilebilir.
 */
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MODEL = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

/** Uzun dokümanlarda bile bir istek bundan uzun sürmemeli. */
const TIMEOUT_MS = 60_000;

export class AiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AiError";
  }
}

/** Standart JSON Schema'nın burada kullanılan alt kümesi. */
export type ResponseSchema =
  | { type: "string" }
  | { type: "array"; items: ResponseSchema }
  | { type: "object"; properties: Record<string, ResponseSchema>; required?: string[] };

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

type GeminiResponse = {
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
  }>;
  promptFeedback?: { blockReason?: string };
};

/**
 * Google'ın hata gövdesi `{ error: { code, message, status } }`. Kullanıcıya
 * ham JSON yerine anlaşılır bir cümle gösterilsin.
 */
function describeHttpError(status: number, body: string): AiError {
  let detail = "";
  try {
    detail = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? "";
  } catch {
    detail = body.slice(0, 200);
  }

  if (status === 429) {
    return new AiError("Yapay zekâ kotası doldu. Bir dakika sonra tekrar deneyin.", 429);
  }
  if (status === 400 && /api key/i.test(detail)) {
    return new AiError("GEMINI_API_KEY geçersiz. Anahtarı AI Studio'dan yenileyin.", 503);
  }
  if (status === 403) {
    return new AiError(
      "Gemini anahtarının bu modele erişimi yok. Anahtarı ya da GEMINI_MODEL'i kontrol edin.",
      503,
    );
  }
  if (status === 404) {
    return new AiError(
      `"${MODEL}" modeli bulunamadı; kapatılmış olabilir. GEMINI_MODEL ile güncel bir model seçin.`,
      503,
    );
  }
  return new AiError(
    `Yapay zekâ servisi ${status} döndürdü.${detail ? ` ${detail.slice(0, 300)}` : ""}`,
    502,
  );
}

type GenerateOptions = {
  /** Metin istemi ya da metin + görsel parçaları. */
  parts: Part[];
  schema: ResponseSchema;
};

/**
 * İstemi gönderir, yanıtı şemaya uygun JSON olarak döndürür. Biçimin
 * ayrıntısını çağıran doğrular; burada yalnızca JSON'un parse edildiği
 * kontrol ediliyor.
 */
export async function generateJson<T>({ parts, schema }: GenerateOptions): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiError("GEMINI_API_KEY tanımlı değil.", 503);
  }

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: schema,
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    throw new AiError(
      timedOut ? "Yapay zekâ servisi zamanında yanıt vermedi." : "Yapay zekâ servisine ulaşılamadı.",
      504,
    );
  }

  if (!response.ok) {
    throw describeHttpError(response.status, await response.text().catch(() => ""));
  }

  const payload = (await response.json()) as GeminiResponse;

  if (payload.promptFeedback?.blockReason) {
    throw new AiError(
      `İstek güvenlik filtresine takıldı (${payload.promptFeedback.blockReason}).`,
      422,
    );
  }

  const candidate = payload.candidates?.[0];
  const raw = (candidate?.content?.parts ?? [])
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text)
    .join("");

  if (!raw) {
    const reason = candidate?.finishReason;
    throw new AiError(
      reason && reason !== "STOP"
        ? `Yapay zekâ yanıtı tamamlayamadı (${reason}).`
        : "Yapay zekâ servisi boş yanıt döndürdü.",
      502,
    );
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    // MAX_TOKENS gibi yarıda kesilen yanıtlar geçersiz JSON olarak gelir.
    throw new AiError(
      candidate?.finishReason === "MAX_TOKENS"
        ? "Yanıt çok uzun olduğu için yarıda kesildi. Metni bölerek deneyin."
        : "Yapay zekâ servisi geçersiz JSON döndürdü.",
      502,
    );
  }
}

/** Dizi yanıtının metin dizisi olduğunu ve uzunluğun tuttuğunu doğrular. */
export function assertStringArray(value: unknown, expectedLength: number): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new AiError("Yapay zekâ servisi beklenen biçimde yanıt vermedi.", 502);
  }

  // Uzunluk tutmazsa hizalama kayar ve sonuçlar yanlış alanlara yazılır;
  // eksik sonuçla devam etmektense hata vermek daha güvenli.
  if (value.length !== expectedLength) {
    throw new AiError(
      `Yanıt sayısı uyuşmadı: ${expectedLength} metin gönderildi, ${value.length} yanıt geldi.`,
      502,
    );
  }

  return value as string[];
}
