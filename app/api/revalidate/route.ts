import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";

import { REVALIDATE_TAG } from "@/sanity/lib/live";

/**
 * Sanity webhook'unun çağırdığı uç nokta: bir belge yayınlandığında,
 * değiştiğinde ya da silindiğinde tüm Sanity verisinin önbelleğini düşürür.
 *
 * `<SanityLive />` yalnızca siteyi o anda açık tutan bir ziyaretçi varsa
 * önbelleği temizleyebiliyor; bu uç nokta yayının her durumda siteye
 * yansımasını sağlıyor. Kurulum: README → "İçerik güncellemeleri".
 *
 * İstek, `SANITY_REVALIDATE_SECRET` ile imzalanmış olmalı; imzasız ya da
 * yanlış imzalı istekler reddedilir.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) {
    return Response.json(
      { message: "SANITY_REVALIDATE_SECRET tanımlı değil." },
      { status: 500 },
    );
  }

  try {
    // Üçüncü argüman: Content Lake'in yeni sürümü sunmasını bekler, böylece
    // hemen ardından gelen ilk istek eski veriyi önbelleğe geri yazmaz.
    const { isValidSignature, body } = await parseBody<{ _type?: string }>(req, secret, true);

    if (!isValidSignature) {
      return Response.json({ message: "Geçersiz imza." }, { status: 401 });
    }

    // Harici bir sistemden geldiği için anında süresi dolsun: bir sonraki
    // ziyaretçi bayat sayfa yerine güncel içeriği görür.
    revalidateTag(REVALIDATE_TAG, { expire: 0 });

    return Response.json({ revalidated: true, type: body?._type ?? null, now: Date.now() });
  } catch (error) {
    console.error("Sanity revalidate webhook hatası:", error);
    return Response.json({ message: "İstek işlenemedi." }, { status: 400 });
  }
}
