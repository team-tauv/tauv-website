"use client";

import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

/**
 * Kayan şeridin hareket eden kısmı ve onu durduran düğme.
 *
 * Fareyle üstüne gelmek ve klavyeyle bir logoya odaklanmak şeridi zaten
 * durduruyor; düğme dokunmatik ekranlar ve kalıcı durdurmak isteyenler için
 * (WCAG 2.2.2: beş saniyeden uzun süren hareket durdurulabilmeli).
 * Logolar sunucuda üretilip `children` olarak geliyor; burada yalnızca
 * oynat/durdur durumu tutuluyor.
 */
export function MarqueeTrack({ children }: { children: ReactNode }) {
  const t = useTranslations("home");
  const [paused, setPaused] = useState(false);

  return (
    <>
      <div className="relative mt-8 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
        <ul
          className="animate-marquee flex w-max items-center gap-16 focus-within:[animation-play-state:paused] hover:[animation-play-state:paused]"
          style={paused ? { animationPlayState: "paused" } : undefined}
        >
          {children}
        </ul>
      </div>

      {/* Hareketi azalt açıkken şerit zaten durgun; düğmeye gerek yok. */}
      <div className="mt-6 flex justify-center motion-reduce:hidden">
        <button
          type="button"
          onClick={() => setPaused((value) => !value)}
          className="text-muted-foreground hover:text-foreground hover:bg-accent inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors"
        >
          {paused ? (
            <Play className="size-3.5" aria-hidden />
          ) : (
            <Pause className="size-3.5" aria-hidden />
          )}
          {paused ? t("marqueePlay") : t("marqueePause")}
        </button>
      </div>
    </>
  );
}
