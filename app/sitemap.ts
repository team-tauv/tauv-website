import type { MetadataRoute } from "next";
import { locales } from "@/lib/locales";
import { absoluteUrl, languageAlternates, type Href } from "@/lib/seo";
import { DEPARTMENT_VALUES } from "@/lib/taxonomy";
import { FETCH_OPTIONS, sanityFetch } from "@/sanity/lib/live";
import { NEWS_SLUGS_QUERY, VEHICLE_SLUGS_QUERY } from "@/sanity/lib/queries";

/**
 * Bir sayfanın her dil sürümü ayrı bir <url> olarak yazılır ve her biri
 * kümenin tamamını (kendisi dahil) `alternates.languages` ile bildirir —
 * Google'ın örneğindeki biçim. Arama motoru böylece /araclar, /en/vehicles ve
 * /de/fahrzeuge'yi aynı sayfanın dil sürümleri olarak görür. Küme <head>'deki
 * hreflang ile aynı fonksiyondan geliyor (lib/seo.ts); ikisi çelişirse Google
 * çifti yok sayar.
 */
function entries(href: Href, lastModified?: string | null): MetadataRoute.Sitemap {
  const languages = languageAlternates(href);
  return locales.map((locale) => ({
    url: absoluteUrl(href, locale),
    ...(lastModified ? { lastModified } : {}),
    alternates: { languages },
  }));
}

const STATIC_PAGES = [
  "/",
  "/about",
  "/vehicles",
  "/competitions",
  "/sponsors",
  "/news",
  "/contact",
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [vehicles, news] = await Promise.all([
    sanityFetch({ query: VEHICLE_SLUGS_QUERY, perspective: "published", ...FETCH_OPTIONS }),
    sanityFetch({ query: NEWS_SLUGS_QUERY, perspective: "published", ...FETCH_OPTIONS }),
  ]);

  return [
    ...STATIC_PAGES.flatMap((href) => entries(href)),

    /**
     * Departman sayfaları yalnızca üst menünün açılır panelinden erişilebiliyor
     * ve o panel açılmadan DOM'a girmiyor — yani tarayıcı robotları bu
     * sayfaları bağlantı üzerinden bulamaz. Sitemap tek keşif yolu.
     */
    ...DEPARTMENT_VALUES.flatMap((department) =>
      entries({ pathname: "/about/[department]", params: { department } }),
    ),

    ...vehicles.data
      .filter((item) => item.slug)
      .flatMap((item) =>
        entries({ pathname: "/vehicles/[slug]", params: { slug: item.slug! } }, item._updatedAt),
      ),

    ...news.data
      .filter((item) => item.slug)
      .flatMap((item) =>
        entries({ pathname: "/news/[slug]", params: { slug: item.slug! } }, item._updatedAt),
      ),
  ];
}
