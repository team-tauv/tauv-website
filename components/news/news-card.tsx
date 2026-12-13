import { Newspaper } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { SanityImageCropped } from "@/components/shared/sanity-image";
import { cn } from "@/lib/utils";
import type { LATEST_NEWS_QUERY_RESULT } from "@/types/sanity.types";

type NewsItem = LATEST_NEWS_QUERY_RESULT[number];

/**
 * `wide`: listede tek yazı varken kullanılan yatay kart — dar kart üç
 * sütunluk ızgarada tek başına kalıp satırın üçte ikisini boş bırakıyordu.
 */
export function NewsCard({ item, wide = false }: { item: NewsItem; wide?: boolean }) {
  const t = useTranslations("common");
  const format = useFormatter();
  if (!item.slug) return null;

  return (
    <article className="group border-border bg-surface hover:border-primary/50 flex flex-col overflow-hidden rounded-xl border transition duration-300 hover:-translate-y-1">
      <Link
        href={{ pathname: "/news/[slug]", params: { slug: item.slug } }}
        className={cn("flex flex-1 flex-col", wide && "sm:flex-row")}
      >
        <div
          className={cn(
            "bg-background relative aspect-16/9 overflow-hidden",
            wide && "sm:w-1/2 sm:shrink-0",
          )}
        >
          {item.coverImage?.asset ? (
            <SanityImageCropped
              image={item.coverImage}
              alt={item.coverImage.alt || item.title || ""}
              width={wide ? 1200 : 800}
              height={wide ? 675 : 450}
              sizes={
                wide
                  ? "(max-width: 640px) 100vw, 640px"
                  : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              }
              className="size-full transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <ImagePlaceholder icon={Newspaper} />
          )}
        </div>

        <div className={cn("flex flex-1 flex-col p-5", wide && "sm:p-8")}>
          {item.publishedAt ? (
            <time
              dateTime={item.publishedAt}
              className="text-muted-foreground text-xs font-medium tabular-nums"
            >
              {format.dateTime(new Date(item.publishedAt), {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
            </time>
          ) : null}

          <h3
            className={cn(
              "group-hover:text-primary mt-2 text-lg leading-snug font-bold tracking-tight transition-colors",
              wide && "sm:text-2xl",
            )}
          >
            {item.title}
          </h3>

          {item.excerpt ? (
            <p
              className={cn(
                "text-muted-foreground mt-3 line-clamp-3 text-sm leading-relaxed",
                wide && "sm:line-clamp-5 sm:text-base",
              )}
            >
              {item.excerpt}
            </p>
          ) : null}

          <span className="text-primary mt-auto pt-5 text-sm font-medium">{t("readMore")} →</span>
        </div>
      </Link>
    </article>
  );
}
