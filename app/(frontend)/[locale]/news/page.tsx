import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { defaultLocale } from "@/lib/locales";
import { buildMetadata } from "@/lib/seo";
import { FETCH_OPTIONS, sanityFetch } from "@/sanity/lib/live";
import { NEWS_QUERY } from "@/sanity/lib/queries";
import { SectionHeading } from "@/components/shared/section-heading";
import { NewsGrid } from "@/components/news/news-grid";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: "seo.news" });
  return buildMetadata({
    locale,
    href: "/news",
    title: t("title"),
    description: t("description"),
  });
}

export default async function NewsPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "news" });
  const { data: items } = await sanityFetch({
    query: NEWS_QUERY,
    params: { locale, defaultLocale },
    ...FETCH_OPTIONS,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12 sm:pb-24 lg:px-8">
      <SectionHeading
        as="h1"
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("description")}
      />

      {items.length === 0 ? (
        <p className="border-border text-muted-foreground mt-12 rounded-xl border border-dashed p-16 text-center text-sm">
          {t("empty")}
        </p>
      ) : (
        <NewsGrid items={items} className="mt-12" />
      )}
    </div>
  );
}
