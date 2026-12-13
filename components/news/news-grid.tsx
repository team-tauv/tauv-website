import { FadeIn } from "@/components/shared/fade-in";
import { NewsCard } from "@/components/news/news-card";
import { cn } from "@/lib/utils";
import type { LATEST_NEWS_QUERY_RESULT } from "@/types/sanity.types";

/**
 * Yazı ızgarası; sütun sayısı yazı sayısından geliyor. Sabit üç sütunda tek
 * yazı satırın üçte birinde kalıyor, yanı boş görünüyordu: tek yazı yatay
 * geniş kart, iki yazı iki sütun olur.
 */
export function NewsGrid({
  items,
  className,
}: {
  items: LATEST_NEWS_QUERY_RESULT;
  className?: string;
}) {
  if (items.length === 1) {
    return (
      <FadeIn className={className}>
        <NewsCard item={items[0]!} wide />
      </FadeIn>
    );
  }

  return (
    <ul
      className={cn("grid gap-6 sm:grid-cols-2", items.length > 2 && "lg:grid-cols-3", className)}
    >
      {items.map((item, index) => (
        <FadeIn key={item._id} as="li" index={index}>
          <NewsCard item={item} />
        </FadeIn>
      ))}
    </ul>
  );
}
