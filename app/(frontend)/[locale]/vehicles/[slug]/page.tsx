import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Trophy } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { defaultLocale } from "@/lib/locales";
import { absoluteUrl, breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { FETCH_OPTIONS, sanityFetch } from "@/sanity/lib/live";
import { VEHICLE_BY_SLUG_QUERY, VEHICLE_SLUGS_QUERY } from "@/sanity/lib/queries";
import { urlFor } from "@/sanity/lib/image";
import { SanityImageCropped } from "@/components/shared/sanity-image";
import { PortableText } from "@/components/shared/portable-text";
import { SpecCards } from "@/components/vehicles/spec-cards";
import { VehicleGallery } from "@/components/vehicles/vehicle-gallery";
import { VehicleModelViewer } from "@/components/vehicles/vehicle-model-viewer";
import { JsonLd } from "@/components/shared/json-ld";

export async function generateStaticParams() {
  const { data } = await sanityFetch({
    query: VEHICLE_SLUGS_QUERY,
    perspective: "published",
    ...FETCH_OPTIONS,
  });

  return routing.locales.flatMap((locale) =>
    data.filter((item) => item.slug).map((item) => ({ locale, slug: item.slug! })),
  );
}

async function getVehicle(locale: string, slug: string) {
  const { data } = await sanityFetch({
    query: VEHICLE_BY_SLUG_QUERY,
    params: { slug, locale, defaultLocale },
    ...FETCH_OPTIONS,
  });
  return data;
}

export async function generateMetadata(props: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await props.params;
  const vehicle = await getVehicle(locale, slug);
  if (!vehicle) return {};

  const t = await getTranslations({ locale, namespace: "seo.vehicle" });

  // Yalnızca araç adı ("Altay · TAUV") aramada hiçbir şey anlatmıyor; CMS'te
  // SEO başlığı girilmediyse tip ve yıl eklenmiş bir başlık kuruluyor.
  const values = {
    name: vehicle.title ?? slug,
    type: vehicle.type ?? "",
    year: vehicle.year ?? "",
  };
  const complete = Boolean(vehicle.title && vehicle.type && vehicle.year);

  return buildMetadata({
    locale,
    href: { pathname: "/vehicles/[slug]", params: { slug } },
    title: vehicle.seo?.title || (complete ? t("title", values) : vehicle.title),
    // Slogan alanı bazı araçlarda uzun bir paragraf; buildMetadata 160
    // karaktere kırpıyor. Hiç yoksa şablon açıklama.
    description:
      vehicle.seo?.description ||
      vehicle.tagline ||
      (complete ? t("description", values) : undefined),
    image: vehicle.seo?.ogImage?.asset ? vehicle.seo.ogImage : vehicle.mainImage,
    imageAlt: vehicle.title,
    noIndex: vehicle.seo?.noIndex ?? false,
  });
}

export default async function VehicleDetailPage(props: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await props.params;
  setRequestLocale(locale);

  const vehicle = await getVehicle(locale, slug);
  if (!vehicle) notFound();

  const t = await getTranslations({ locale, namespace: "vehicle" });
  const tSeo = await getTranslations({ locale, namespace: "seo" });

  // Model yüklenene kadar gösterilen kare. Ayrı poster girilmediyse kapak görseli.
  const hasSpecs = Boolean(vehicle.specs && vehicle.specs.length > 0);
  const hasDescription = Boolean(vehicle.description && vehicle.description.length > 0);
  const hasGallery = Boolean(vehicle.gallery && vehicle.gallery.length > 0);
  const hasCompetitions = Boolean(vehicle.competitions && vehicle.competitions.length > 0);
  // Açıklama ve galeri yoksa sol sütun boş kalıp yarışmalar sağda yalnız
  // duruyordu; o durumda liste tam genişliğe yayılır.
  const hasMainColumn = hasDescription || hasGallery;

  const posterSource = vehicle.modelPoster?.asset ? vehicle.modelPoster : vehicle.mainImage;
  const posterUrl = posterSource?.asset
    ? urlFor({ _type: "image", asset: { _type: "reference", _ref: posterSource.asset._id } })
        .width(1200)
        .fit("max")
        .url()
    : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12 sm:pb-24 lg:px-8">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tSeo("home.breadcrumb"), url: absoluteUrl("/", locale) },
          { name: t("listTitle"), url: absoluteUrl("/vehicles", locale) },
          {
            name: vehicle.title ?? slug,
            url: absoluteUrl({ pathname: "/vehicles/[slug]", params: { slug } }, locale),
          },
        ])}
      />
      <Link
        href="/vehicles"
        className="text-muted-foreground hover:text-primary -my-3 inline-flex min-h-11 items-center gap-1.5 text-sm transition-colors"
      >
        <ArrowLeft className="size-4" />
        {t("backToList")}
      </Link>

      <header className="mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="border-input text-foreground rounded-md border px-2.5 py-1 font-mono text-xs font-bold">
            {vehicle.type}
          </span>
          <span className="text-muted-foreground font-mono text-sm">{vehicle.year}</span>
          {vehicle.status ? (
            <span className="text-muted-foreground bg-surface rounded-md px-2.5 py-1 text-xs">
              {t(`status.${vehicle.status}`)}
            </span>
          ) : null}
        </div>

        <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">{vehicle.title}</h1>

        {vehicle.tagline ? (
          <p className="text-muted-foreground mt-4 max-w-2xl text-lg leading-relaxed">
            {vehicle.tagline}
          </p>
        ) : null}
      </header>

      {vehicle.mainImage?.asset ? (
        <div className="relative mt-10">
          <SanityImageCropped
            image={vehicle.mainImage}
            alt={vehicle.mainImage.alt || vehicle.title || ""}
            width={1600}
            height={900}
            priority
            sizes="(max-width: 1152px) 100vw, 1152px"
            className="border-border w-full rounded-xl border"
          />

          {/* Kartlar görselin üzerinde yalnızca lg ve üstünde (tek satır, 4 kolon).
              Tablet genişliğinde 3 kolona dizilip fotoğrafın %75'ini örtüyordu;
              6+ özellikte görselin üstünden taşıp başlığa biniyordu. */}
          {hasSpecs ? (
            <>
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-3/4 rounded-b-xl bg-linear-to-t from-black/85 via-black/50 to-transparent lg:block"
                aria-hidden
              />
              <div className="absolute inset-x-0 bottom-0 hidden p-6 lg:block">
                <h2 className="mb-3 text-xs font-bold tracking-wide text-white/70 uppercase">
                  {t("specs")}
                </h2>
                <SpecCards specs={vehicle.specs} tone="overlay" />
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {hasSpecs ? (
        <div className={vehicle.mainImage?.asset ? "mt-8 lg:hidden" : "mt-10"}>
          <h2 className="mb-3 text-sm font-bold tracking-wide uppercase">{t("specs")}</h2>
          <SpecCards specs={vehicle.specs} />
        </div>
      ) : null}

      {hasMainColumn || hasCompetitions ? (
        <div
          className={
            hasMainColumn ? "mt-16 grid gap-12 lg:grid-cols-[1fr_20rem] lg:gap-16" : "mt-16"
          }
        >
          {hasMainColumn ? (
            <div className="min-w-0">
              <PortableText value={vehicle.description} />

              {hasGallery ? (
                <div className={hasDescription ? "mt-14" : undefined}>
                  <h2 className="mb-5 text-sm font-bold tracking-wide uppercase">{t("gallery")}</h2>
                  <VehicleGallery images={vehicle.gallery} />
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Yarışma listesi yan sütunda sabit kalır; uzun açıklamada kaybolmasın. */}
          <aside className={hasMainColumn ? "lg:sticky lg:top-24 lg:self-start" : undefined}>
            {vehicle.competitions && vehicle.competitions.length > 0 ? (
              <div>
                <h2 className="mb-4 text-sm font-bold tracking-wide uppercase">
                  {t("competitions")}
                </h2>
                <ul
                  className={
                    hasMainColumn ? "space-y-3" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                  }
                >
                  {vehicle.competitions.map((competition) => (
                    <li
                      key={competition._id}
                      className="border-border bg-surface flex items-start gap-3 rounded-lg border p-3"
                    >
                      <Trophy className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{competition.name}</p>
                        <p className="text-muted-foreground text-xs">
                          {[competition.year, competition.result].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {/* 3B model ana görselle aynı genişlikte dursun diye gridin dışında. */}
      {/* Kendi GLB'miz varsa o kazanır; renderUrl yalnızca yedek (Sketchfab vb.). */}
      {vehicle.model3dUrl ? (
        <div className="mt-16">
          <h2 className="mb-5 text-sm font-bold tracking-wide uppercase">{t("render3d")}</h2>
          <VehicleModelViewer
            src={vehicle.model3dUrl}
            alt={`${vehicle.title ?? ""} — ${t("render3d")}`}
            poster={posterUrl}
          />
        </div>
      ) : vehicle.renderUrl ? (
        <div className="mt-16">
          <h2 className="mb-5 text-sm font-bold tracking-wide uppercase">{t("render3d")}</h2>
          <div className="border-border aspect-video overflow-hidden rounded-xl border">
            <iframe
              src={vehicle.renderUrl}
              title={`${vehicle.title ?? ""} — ${t("render3d")}`}
              loading="lazy"
              allow="autoplay; fullscreen; xr-spatial-tracking"
              allowFullScreen
              className="size-full"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
