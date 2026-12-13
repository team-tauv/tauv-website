import type { Metadata } from "next";
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";
import { defaultLocale, isLocale, locales, openGraphLocales, type Locale } from "@/lib/locales";
import { FETCH_OPTIONS, sanityFetch } from "@/sanity/lib/live";
import { SEO_DEFAULTS_QUERY } from "@/sanity/lib/queries";
import { urlForCrop } from "@/sanity/lib/image";
import type { ImageField } from "@/types";

/**
 * Sitenin kanonik kök adresi. Sonundaki eğik çizgi atılır ki yollarla
 * birleştirirken "//" oluşmasın. robots.ts, sitemap.ts ve metadata buradan okur.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);

export type Href = Parameters<typeof getPathname>[0]["href"];

function toLocale(value: string): Locale {
  return isLocale(value) ? value : defaultLocale;
}

/** Bir rotanın verilen dildeki tam adresi: /araclar → https://…/araclar */
export function absoluteUrl(href: Href, locale: string) {
  return `${SITE_URL}${getPathname({ href, locale: toLocale(locale) })}`;
}

/**
 * hreflang kümesi: her dil kendini de içerir (Google'ın şartı), `x-default`
 * önek almayan varsayılan dile (tr) gider. Sitemap ve <head> aynı fonksiyonu
 * kullandığı için iki yerdeki sinyal hiçbir zaman ayrışmaz.
 */
export function languageAlternates(href: Href) {
  return {
    ...Object.fromEntries(locales.map((locale) => [locale, absoluteUrl(href, locale)])),
    "x-default": absoluteUrl(href, defaultLocale),
  };
}

/**
 * Meta açıklamayı arama sonucunda kesilmeyecek uzunluğa indirir. Kelimenin
 * ortasından bölmez; kısaltıldıysa sonuna "…" koyar. Satır sonları tek
 * boşluğa iner (CMS'teki çok satırlı alanlar için).
 */
export function clampText(text: string | null | undefined, max = 160) {
  if (!text) return undefined;
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return undefined;
  if (flat.length <= max) return flat;

  const cut = flat.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

/**
 * Site Ayarları'ndaki SEO varsayılanları. Aynı istek içinde layout ve sayfa
 * ikisi de çağırdığında Sanity'ye tek kez gidilsin diye `cache` ile sarıldı.
 */
export const getSeoDefaults = cache(async (locale: string) => {
  const { data } = await sanityFetch({
    query: SEO_DEFAULTS_QUERY,
    params: { locale, defaultLocale },
    ...FETCH_OPTIONS,
  });
  return data;
});

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

/** Sanity görselinden 1200×630 paylaşım görseli; odak noktasına göre kırpar. */
export function ogImage(image: ImageField, alt?: string | null) {
  if (!image?.asset?._id) return undefined;

  const url = urlForCrop(
    {
      _type: "image",
      asset: { _type: "reference", _ref: image.asset._id },
      ...(image.hotspot ? { hotspot: image.hotspot } : {}),
      ...(image.crop ? { crop: image.crop } : {}),
    },
    OG_WIDTH,
    OG_HEIGHT,
  ).url();
  // urlForCrop `auto=format` ekliyor: Sanity biçimi isteğin Accept başlığına
  // göre seçer, WebP okumayan paylaşım önizleyicileri JPEG alır.

  return { url, width: OG_WIDTH, height: OG_HEIGHT, alt: image.alt || alt || undefined };
}

type PageSeo = {
  locale: string;
  /** Rotanın dosya sistemi yolu ("/vehicles" ya da params'lı nesne). */
  href: Href;
  /** Sekme başlığı; layout'taki şablon "· TAUV" ekler. */
  title?: string | null;
  /** Şablonu atla — ana sayfa gibi başlığı zaten marka adıyla başlayanlar için. */
  absoluteTitle?: boolean;
  description?: string | null;
  /** Sayfaya özgü görsel. Yoksa Site Ayarları'ndaki yedek zincirine düşer. */
  image?: ImageField;
  imageAlt?: string | null;
  type?: "website" | "article";
  publishedTime?: string | null;
  modifiedTime?: string | null;
  noIndex?: boolean;
};

/**
 * Her sayfanın generateMetadata'sı bunu döndürür.
 *
 * Next metadata'yı segmentler arasında *sığ* birleştiriyor: bir sayfa
 * `openGraph` verdiği anda layout'taki siteName/locale kayboluyor. Bu yüzden
 * OG ve Twitter alanları burada her seferinde eksiksiz kuruluyor. Kanonik
 * adres ve hreflang da layout'a konamaz — o zaman her alt sayfa ana sayfayı
 * kanonik gösterirdi.
 */
export async function buildMetadata(page: PageSeo): Promise<Metadata> {
  const locale = toLocale(page.locale);
  const [defaults, t] = await Promise.all([
    getSeoDefaults(locale),
    getTranslations({ locale, namespace: "metadata" }),
  ]);

  const siteName = t("siteName");
  const title = page.title || defaults?.title || t("defaultTitle");
  const description =
    clampText(page.description) ?? clampText(defaults?.description) ?? t("defaultDescription");
  const url = absoluteUrl(page.href, locale);

  const image =
    ogImage(page.image, page.imageAlt ?? title) ??
    ogImage(defaults?.ogImage, siteName) ??
    ogImage(defaults?.teamPhoto, siteName) ??
    ogImage(defaults?.heroPoster, siteName);

  return {
    title: page.absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: languageAlternates(page.href) },
    ...(page.noIndex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: page.type ?? "website",
      siteName,
      url,
      title,
      description,
      locale: openGraphLocales[locale],
      alternateLocale: locales.filter((l) => l !== locale).map((l) => openGraphLocales[l]),
      ...(image ? { images: [image] } : {}),
      ...(page.type === "article"
        ? {
            ...(page.publishedTime ? { publishedTime: page.publishedTime } : {}),
            ...(page.modifiedTime ? { modifiedTime: page.modifiedTime } : {}),
          }
        : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [{ url: image.url, alt: image.alt }] } : {}),
    },
  };
}

/* ------------------------------ Yapılandırılmış veri ------------------------------ */

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/**
 * Kuruma başka sayfalardan verilen kısa referans. Google `@id`'yi sayfalar
 * arasında çözmüyor; yazar/yayıncı alanında ad ve logo sayfanın kendisinde
 * bulunmalı, yoksa Article zengin sonucu "author.name eksik" uyarısı veriyor.
 */
export function organizationRef(name: string) {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name,
    url: SITE_URL,
    logo: `${SITE_URL}/icon.png`,
  };
}

/** Ana sayfa → … → mevcut sayfa. Son öğe de URL taşır (Google öneriyor). */
export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; url: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
