import { AiError } from "./gemini";

/**
 * Studio'nun çağırdığı yapay zekâ uç noktalarının ortak kapısı.
 *
 * Studio çerezi sanity.io alan adında durduğu için bu uç noktalarda gerçek
 * bir kullanıcı doğrulaması yapılamıyor; koruma, anahtarın kotasını
 * tüketecek kaba kullanımı engellemeye yönelik: aynı origin kontrolü + IP
 * başına hız sınırı. Kota aşımı ücret doğurmuyor, servis yalnızca 429 veriyor.
 *
 * Uç noktalar bilerek dar tutuldu (çevir, düzelt, belirli alanlar için öneri):
 * serbest istem kabul eden bir uç nokta olsaydı kötüye kullanım çok daha
 * kolay olurdu.
 */

/** IP başına 1 dakikada izin verilen istek sayısı (tüm AI uç noktaları toplamı). */
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

// Sunucu örneği başına tutuluyor; birden fazla örnek çalışırsa sınır örnek
// başına uygulanır. Bu ölçekte yeterli, kalıcı bir depo eklemeye değmez.
const hits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_LIMIT;
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  // Origin başlığı yoksa (tarayıcı dışı istemci) engellemiyoruz; asıl kapı
  // hız sınırı. Varsa isteğin gittiği host ile eşleşmek zorunda.
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** İstek geçemezse döndürülecek yanıtı, geçerse `null` verir. */
export function guardAiRequest(request: Request): Response | null {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Geçersiz origin." }, { status: 403 });
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  if (isRateLimited(ip)) {
    return Response.json(
      { error: "Çok fazla istek. Bir dakika sonra tekrar deneyin." },
      { status: 429 },
    );
  }

  return null;
}

/** Yapay zekâ hatasını istemciye anlamlı bir yanıta çevirir, gerisini loglar. */
export function aiErrorResponse(error: unknown, label: string): Response {
  if (error instanceof AiError) {
    console.error(`${label} hatası:`, error.message);
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error(`Beklenmeyen ${label.toLocaleLowerCase("tr")} hatası:`, error);
  return Response.json(
    { error: `${label} sırasında beklenmeyen bir hata oluştu.` },
    { status: 500 },
  );
}
