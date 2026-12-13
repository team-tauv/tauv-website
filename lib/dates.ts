import type { useFormatter } from "next-intl";

type Formatter = ReturnType<typeof useFormatter>;

/**
 * Yarışma tarihini metne çevirir.
 *
 * - Yalnızca başlangıç varsa "Eylül 2026": Studio'da gün bilinmiyorsa ayın
 *   ilk günü girildiği için gün gösterilmiyor.
 * - Bitiş tarihi de varsa gün dahil aralık: "12–16 Eylül 2026",
 *   "28 Ağustos – 2 Eylül 2026", "30 Aralık 2026 – 2 Ocak 2027".
 *   Ortak ay/yılı tekrar etmemeyi Intl'in formatRange'i diline göre çözüyor.
 */
export function formatCompetitionDate(
  format: Formatter,
  date: string,
  endDate?: string | null,
): string {
  const start = new Date(date);

  if (endDate && endDate !== date) {
    return format.dateTimeRange(start, new Date(endDate), {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  return format.dateTime(start, { month: "long", year: "numeric" });
}
