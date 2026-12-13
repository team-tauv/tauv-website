import { defineLive } from "next-sanity/live";
import { client } from "./client";
import { readToken } from "../env";

/**
 * İçerik güncellendiğinde önbelleği iki yol temizler:
 *
 * 1. `<SanityLive />`: siteyi o anda açık tutan bir ziyaretçinin tarayıcısı
 *    Sanity'den olay alıp ilgili etiketleri geçersiz kılar. Yayın anında
 *    kimse siteyi açık tutmuyorsa (Studio'da SanityLive yok) hiçbir şey olmaz.
 * 2. Sanity webhook'u → `app/api/revalidate`: yayın anında sunucudan
 *    `REVALIDATE_TAG` etiketini düşürür. Asıl güvence budur.
 *
 * Token yoksa (örn. ilk kurulumda) sanityFetch yine çalışır; yalnızca canlı
 * güncelleme ve taslak önizleme devre dışı kalır, build kırılmaz.
 */
export const { sanityFetch, SanityLive } = defineLive({
  client,
  browserToken: readToken || undefined,
  serverToken: readToken || undefined,
});

/**
 * Her sanityFetch çağrısına geçilecek sabit seçenekler.
 *
 * `stega: false` literal olarak verilmek zorunda: atlanırsa react-server
 * ortamında stega kendiliğinden açılıyor ve dönen her string `StegaString<T>`
 * ile markalanıyor — typegen'in ürettiği düz tiplerle uyuşmuyor.
 * (defineLive'ın kendi seçeneği değil, çağrı başına veriliyor.)
 *
 * `tags`: her sorgu ortak `REVALIDATE_TAG` etiketini de taşır; webhook bu tek
 * etiketi düşürerek tüm Sanity verisini yeniler. Site küçük olduğu için
 * belge bazında ince ayar yapmaya değmez.
 */
export const REVALIDATE_TAG = "sanity";

export const FETCH_OPTIONS = { stega: false as const, tags: [REVALIDATE_TAG] };
