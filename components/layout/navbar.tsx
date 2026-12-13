"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { NAV_ITEMS } from "@/lib/constants";
import { DEPARTMENT_VALUES } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./logo";
import { DesktopNav, type NavVehicle } from "./nav-dropdown";

export function Navbar({ vehicles }: { vehicles: NavVehicle[] }) {
  const t = useTranslations("nav");
  const tDept = useTranslations("departments");
  const tHero = useTranslations("hero");
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Ana sayfa bağlantısına basınca amblem bir tur döner. Dönerken gelen yeni
  // tıklamalar turu baştan başlatmıyor; animasyon bitince sınıf kalkıyor ki
  // bir sonraki tıklamada yeniden tetiklenebilsin.
  const [logoSpinning, setLogoSpinning] = useState(false);

  // Sayfa başındayken saydam, kaydırıldığında bulanık zemin.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Rota değişince mobil menü kapansın (geri/ileri tuşları için; menü içindeki
  // tıklamalar ayrıca aşağıda, menü kapsayıcısında kapatılıyor).
  //
  // Bu iş bilerek effect'te yapılmıyor: effect içinde setState çağırmak fazladan
  // bir render turu doğuruyor ve menü bir kare açık kalıyor. React'in "prop
  // değişince state'i render sırasında düzelt" kalıbı hem tek turda bitiyor hem
  // de geri/ileri tuşlarıyla gelen gezinmeyi de kapsıyor.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setMenuOpen(false);
  }

  // Menü açıkken arka plan kaymasın.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled || menuOpen
          ? "border-border bg-background/80 border-b backdrop-blur-xl"
          : "border-b border-transparent",
      )}
    >
      <nav className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="rounded-lg transition hover:opacity-80 active:scale-95 active:duration-75"
          aria-label={t("home")}
          onClick={() => setLogoSpinning(true)}
          onAnimationEnd={() => setLogoSpinning(false)}
        >
          <Logo size={38} priority markClassName={logoSpinning ? "animate-spin-once" : undefined} />
        </Link>

        <DesktopNav vehicles={vehicles} />

        <div className="flex items-center gap-2">
          {/* lg (1024px) genişliğinde altı menü maddesi + CTA + dil seçici
              sığmıyor; CTA yalnızca xl'de üst çubukta. Hero ve mobil menüde
              zaten var. */}
          <Button asChild size="sm" className="hidden xl:inline-flex">
            <Link href="/sponsors">{tHero("ctaSponsor")}</Link>
          </Button>
          <LanguageSwitcher className="hidden sm:flex" />
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? t("closeMenu") : t("openMenu")}
            className="border-border text-foreground hover:border-primary hover:text-primary flex size-11 items-center justify-center rounded-lg border transition active:scale-90 active:duration-75 lg:hidden"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            // Menü ekrandan uzun olabiliyor (5 departman + araçlar + CTA + dil
            // seçici). Gövde kaydırması kilitli olduğu için panel kendi içinde
            // kaymazsa alt kısmı hiç görülemiyordu; yükseklik üst çubuğun
            // altında kalan alanla sınırlanıyor ve taşan kısım panelde kayıyor.
            className="border-border bg-background/95 max-h-[calc(100svh-4.5rem)] overflow-y-auto overscroll-contain border-t backdrop-blur-xl lg:hidden"
            // Menüdeki her bağlantı ve dil düğmesi menüyü kapatır. Yalnızca
            // pathname'e bakmak yetmiyor: usePathname() şablon döndürdüğü için
            // aynı sayfaya, başka bir araca/departmana ya da başka bir dile
            // geçişte değer değişmiyor ve menü açık kalıyordu.
            onClick={(event) => {
              if ((event.target as Element).closest("a, button")) setMenuOpen(false);
            }}
          >
            <ul className="flex flex-col gap-1 px-4 py-4 sm:px-6">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                // Mobilde açılır panel yok; alt sayfalar ana bağlantının
                // altında girintili liste olarak duruyor. Dokunmatikte hover
                // diye bir şey olmadığı için panel yerine hep açık liste.
                const children =
                  item.href === "/about"
                    ? DEPARTMENT_VALUES.map((department) => ({
                        key: department,
                        label: tDept(department),
                        href: {
                          pathname: "/about/[department]" as const,
                          params: { department },
                        },
                      }))
                    : item.href === "/vehicles"
                      ? vehicles.flatMap((vehicle) =>
                          vehicle.slug
                            ? [
                                {
                                  key: vehicle._id,
                                  label: vehicle.title ?? "",
                                  href: {
                                    pathname: "/vehicles/[slug]" as const,
                                    params: { slug: vehicle.slug },
                                  },
                                },
                              ]
                            : [],
                        )
                      : [];

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "block rounded-lg px-3 py-3 text-base font-medium transition-colors",
                        isActive
                          ? "bg-accent text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      {t(item.label)}
                    </Link>

                    {children.length > 0 ? (
                      <ul className="border-border mt-1 mb-2 ml-3 space-y-0.5 border-l pl-4">
                        {children.map((child) => (
                          <li key={child.key}>
                            <Link
                              href={child.href}
                              className="text-muted-foreground hover:text-primary block rounded-lg px-3 py-2.5 text-sm transition-colors"
                            >
                              {child.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
              <li className="mt-3">
                <Button asChild className="w-full">
                  <Link href="/sponsors">{tHero("ctaSponsor")}</Link>
                </Button>
              </li>
              <li className="mt-2 sm:hidden">
                <LanguageSwitcher className="w-fit" />
              </li>
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
