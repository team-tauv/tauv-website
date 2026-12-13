import { useTranslations } from "next-intl";
import { SanityImage } from "@/components/shared/sanity-image";
import { FadeIn } from "@/components/shared/fade-in";
import { logoModeClass, TIER_VALUES } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import type { SPONSORS_QUERY_RESULT } from "@/types/sanity.types";

type Sponsors = SPONSORS_QUERY_RESULT;

/**
 * Katman yükseldikçe logo büyür ve satır başına daha az sponsor düşer —
 * hiyerarşi yazıyla değil, yerleşimle anlatılıyor.
 *
 * Izgara değil ortalanmış flex: katmanda sütundan az sponsor olunca (ör. 4
 * sütunda 2 Gümüş) logolar sola yığılıp satırın yarısı boş kalıyordu. Kart
 * genişliği sütun sayısından hesaplanıyor (gap-4 = 1rem), böylece hiyerarşi
 * aynı kalıyor, eksik satır ortalanıyor.
 */
const TIER_LAYOUT: Record<string, { item: string; logo: string }> = {
  main: { item: "w-full sm:w-[calc((100%_-_1rem)/2)]", logo: "h-20 sm:h-24" },
  platinum: {
    item: "w-[calc((100%_-_1rem)/2)] sm:w-[calc((100%_-_2rem)/3)]",
    logo: "h-18 sm:h-20",
  },
  gold: { item: "w-[calc((100%_-_1rem)/2)] sm:w-[calc((100%_-_2rem)/3)]", logo: "h-16" },
  silver: {
    item: "w-[calc((100%_-_1rem)/2)] sm:w-[calc((100%_-_2rem)/3)] lg:w-[calc((100%_-_3rem)/4)]",
    logo: "h-12",
  },
  bronze: {
    item: "w-[calc((100%_-_2rem)/3)] sm:w-[calc((100%_-_3rem)/4)] lg:w-[calc((100%_-_4rem)/5)]",
    logo: "h-10",
  },
  supplier: {
    item: "w-[calc((100%_-_2rem)/3)] sm:w-[calc((100%_-_4rem)/5)] lg:w-[calc((100%_-_5rem)/6)]",
    logo: "h-9",
  },
};

export function SponsorGrid({ sponsors }: { sponsors: Sponsors }) {
  const t = useTranslations("tiers");
  const tSponsors = useTranslations("sponsors");

  if (sponsors.length === 0) {
    return (
      <p className="border-border text-muted-foreground mt-12 rounded-xl border border-dashed p-16 text-center text-sm">
        {tSponsors("empty")}
      </p>
    );
  }

  return (
    <div className="mt-12 space-y-16">
      {TIER_VALUES.map((tier) => {
        const group = sponsors.filter((sponsor) => sponsor.tier === tier);
        if (group.length === 0) return null;

        const layout = TIER_LAYOUT[tier] ?? TIER_LAYOUT.supplier!;

        return (
          <section key={tier}>
            <div className="flex items-center gap-4">
              <h2 className="eyebrow">{t(tier)}</h2>
              <span className="rule-glow h-px flex-1" aria-hidden />
            </div>

            <ul className="mt-6 flex flex-wrap justify-center gap-4">
              {group.map((sponsor, index) => {
                const logo = (
                  <SanityImage
                    image={sponsor.logo}
                    alt={sponsor.name ?? ""}
                    width={480}
                    sizes="(max-width: 640px) 40vw, 240px"
                    className={cn(
                      "w-auto max-w-full object-contain opacity-75 transition-opacity group-hover:opacity-100",
                      layout.logo,
                      logoModeClass(sponsor.logoMode),
                    )}
                  />
                );

                return (
                  <FadeIn key={sponsor._id} as="li" index={index} className={layout.item}>
                    {sponsor.website ? (
                      <a
                        href={sponsor.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group border-border bg-surface hover:border-primary/50 flex h-full items-center justify-center rounded-xl border p-6 transition-colors"
                      >
                        {logo}
                        <span className="sr-only">{sponsor.name}</span>
                      </a>
                    ) : (
                      <div className="group border-border bg-surface flex h-full items-center justify-center rounded-xl border p-6">
                        {logo}
                      </div>
                    )}
                  </FadeIn>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
