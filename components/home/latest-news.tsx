import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/shared/section-heading";
import { NewsGrid } from "@/components/news/news-grid";
import type { LATEST_NEWS_QUERY_RESULT } from "@/types/sanity.types";

export function LatestNews({ items }: { items: LATEST_NEWS_QUERY_RESULT }) {
  const t = useTranslations("home");

  return (
    <section className="py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t("newsEyebrow")}
          title={t("newsTitle")}
          action={
            items.length > 0 ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/news">{t("newsAll")}</Link>
              </Button>
            ) : null
          }
        />

        {items.length === 0 ? (
          <p className="border-border text-muted-foreground mt-10 rounded-xl border border-dashed p-12 text-center text-sm">
            {t("newsEmpty")}
          </p>
        ) : (
          <NewsGrid items={items} className="mt-10" />
        )}
      </div>
    </section>
  );
}
