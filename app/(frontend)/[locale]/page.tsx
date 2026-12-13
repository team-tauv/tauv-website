import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { defaultLocale } from "@/lib/locales";
import { resolveSocials, UNIVERSITY_URL } from "@/lib/constants";
import {
  absoluteUrl,
  buildMetadata,
  getSeoDefaults,
  ORGANIZATION_ID,
  SITE_URL,
  WEBSITE_ID,
} from "@/lib/seo";
import { FETCH_OPTIONS, sanityFetch } from "@/sanity/lib/live";
import {
  FEATURED_VEHICLE_QUERY,
  LATEST_NEWS_QUERY,
  SITE_SETTINGS_QUERY,
  SPONSOR_MARQUEE_QUERY,
  TARGET_COMPETITIONS_QUERY,
} from "@/sanity/lib/queries";

import { Hero } from "@/components/home/hero";
import { StatsBand } from "@/components/home/stats-band";
import { AboutPreview } from "@/components/home/about-preview";
import { SeasonGoals } from "@/components/home/season-goals";
import { FeaturedVehicle } from "@/components/home/featured-vehicle";
import { SponsorMarquee } from "@/components/home/sponsor-marquee";
import { LatestNews } from "@/components/home/latest-news";
import { JsonLd } from "@/components/shared/json-ld";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const [t, defaults] = await Promise.all([
    getTranslations({ locale, namespace: "metadata" }),
    getSeoDefaults(locale),
  ]);

  // Başlık zaten "TAUV — …" ile başlıyor; şablon ikinci kez "· TAUV" eklemesin.
  return buildMetadata({
    locale,
    href: "/",
    title: defaults?.title || t("defaultTitle"),
    absoluteTitle: true,
    description: defaults?.description || t("defaultDescription"),
  });
}

/**
 * Kurum ve site kimliği (schema.org). Google bilgi paneli, site adı ve logo
 * için bunu okur. Yalnızca ana sayfada basılıyor; diğer sayfalar `@id`
 * üzerinden buna bağlanıyor (haber yazısının yayıncısı gibi).
 */
async function homeJsonLd(locale: string) {
  const [t, tFooter, defaults] = await Promise.all([
    getTranslations({ locale, namespace: "metadata" }),
    getTranslations({ locale, namespace: "footer" }),
    getSeoDefaults(locale),
  ]);

  const socials = resolveSocials(defaults?.socials).map((social) => social.url);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORGANIZATION_ID,
        name: t("siteName"),
        alternateName: t("orgName"),
        url: SITE_URL,
        logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.png`, width: 512, height: 512 },
        description: t("defaultDescription"),
        ...(defaults?.contactEmail ? { email: defaults.contactEmail } : {}),
        // Footer'daki adresle aynı kaynak; biri değişince öbürü geride kalmasın.
        address: {
          "@type": "PostalAddress",
          streetAddress: tFooter("universityAddress"),
          addressCountry: "TR",
        },
        parentOrganization: {
          "@type": "CollegeOrUniversity",
          name: tFooter("university"),
          url: UNIVERSITY_URL,
        },
        sameAs: socials,
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: t("siteName"),
        alternateName: t("defaultTitle"),
        url: absoluteUrl("/", locale),
        inLanguage: locale,
        publisher: { "@id": ORGANIZATION_ID },
      },
    ],
  };
}

export default async function HomePage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  const params = { locale, defaultLocale };

  // Sorgular birbirinden bağımsız — sırayla beklemek yerine paralel çalışsın.
  const [settings, featured, sponsors, news, targets, jsonLd] = await Promise.all([
    sanityFetch({ query: SITE_SETTINGS_QUERY, params, ...FETCH_OPTIONS }),
    sanityFetch({ query: FEATURED_VEHICLE_QUERY, params, ...FETCH_OPTIONS }),
    sanityFetch({ query: SPONSOR_MARQUEE_QUERY, params, ...FETCH_OPTIONS }),
    sanityFetch({ query: LATEST_NEWS_QUERY, params, ...FETCH_OPTIONS }),
    sanityFetch({ query: TARGET_COMPETITIONS_QUERY, params, ...FETCH_OPTIONS }),
    homeJsonLd(locale),
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />
      <Hero
        title={settings.data?.heroTitle}
        tagline={settings.data?.heroTagline}
        videoUrl={settings.data?.heroVideo}
        poster={settings.data?.heroPoster}
      />
      <StatsBand stats={settings.data?.stats ?? null} />
      <AboutPreview
        intro={settings.data?.aboutIntro ?? null}
        photo={settings.data?.teamPhoto ?? null}
      />
      <SeasonGoals targets={targets.data} />
      <FeaturedVehicle vehicle={featured.data} />
      <SponsorMarquee sponsors={sponsors.data} />
      <LatestNews items={news.data} />
    </>
  );
}
