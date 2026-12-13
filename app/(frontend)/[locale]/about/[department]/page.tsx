import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { defaultLocale } from "@/lib/locales";
import { absoluteUrl, breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { DEPARTMENT_VALUES, isDepartment } from "@/lib/taxonomy";
import { FETCH_OPTIONS, sanityFetch } from "@/sanity/lib/live";
import { MEMBERS_QUERY } from "@/sanity/lib/queries";
import { FadeIn } from "@/components/shared/fade-in";
import { SectionHeading } from "@/components/shared/section-heading";
import { MemberCard } from "@/components/team/member-card";
import { JsonLd } from "@/components/shared/json-ld";

/** Departman sayısı × dil sayısı kadar sayfa, tamamı derleme anında üretilir. */
export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    DEPARTMENT_VALUES.map((department) => ({ locale, department })),
  );
}

export async function generateMetadata(props: {
  params: Promise<{ locale: string; department: string }>;
}): Promise<Metadata> {
  const { locale, department } = await props.params;
  if (!isDepartment(department)) return {};

  const [t, tSeo] = await Promise.all([
    getTranslations({ locale, namespace: "departments" }),
    getTranslations({ locale, namespace: "seo" }),
  ]);

  const href = { pathname: "/about/[department]", params: { department } } as const;

  // Danışman bir "ekip" değil; "{department} Ekibi" kalıbı ona uymuyor.
  if (department === "advisor") {
    return buildMetadata({
      locale,
      href,
      title: tSeo("advisor.title"),
      description: tSeo("advisor.description"),
    });
  }

  return buildMetadata({
    locale,
    href,
    title: tSeo("department.title", { department: t(department) }),
    description: tSeo("department.description", { department: t(department) }),
  });
}

export default async function DepartmentPage(props: {
  params: Promise<{ locale: string; department: string }>;
}) {
  const { locale, department } = await props.params;
  // URL'ye tanımsız bir departman yazılırsa 404 — sessizce boş liste değil.
  if (!isDepartment(department)) notFound();

  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "departments" });
  const tTeam = await getTranslations({ locale, namespace: "team" });
  const tSeo = await getTranslations({ locale, namespace: "seo" });
  const tAbout = await getTranslations({ locale, namespace: "about" });

  const { data: allMembers } = await sanityFetch({
    query: MEMBERS_QUERY,
    params: { locale, defaultLocale },
    ...FETCH_OPTIONS,
  });

  const members = allMembers.filter((member) => member.department === department);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12 sm:pb-24 lg:px-8">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tSeo("home.breadcrumb"), url: absoluteUrl("/", locale) },
          { name: tAbout("title"), url: absoluteUrl("/about", locale) },
          {
            name: t(department),
            url: absoluteUrl({ pathname: "/about/[department]", params: { department } }, locale),
          },
        ])}
      />
      <Link
        href="/about"
        className="text-muted-foreground hover:text-primary -my-3 inline-flex min-h-11 items-center gap-1.5 text-sm transition-colors"
      >
        <ArrowLeft className="size-4" />
        {tTeam("backToTeam")}
      </Link>

      <SectionHeading
        as="h1"
        className="mt-8"
        eyebrow={tTeam("eyebrow")}
        title={t(department)}
        description={
          department === "advisor"
            ? tTeam("departmentDescriptionAdvisor")
            : tTeam("departmentDescription", { department: t(department) })
        }
      />

      {members.length === 0 ? (
        <p className="border-border text-muted-foreground mt-12 rounded-xl border border-dashed p-16 text-center text-sm">
          {tTeam("departmentEmpty")}
        </p>
      ) : (
        <ul className="mt-12 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {members.map((member, index) => (
            <FadeIn key={member._id} as="li" index={index}>
              <MemberCard member={member} />
            </FadeIn>
          ))}
        </ul>
      )}

      {/* Diğer departmanlara geçiş: kullanıcı üst menüye dönmek zorunda kalmasın. */}
      <nav aria-label={tTeam("filterLabel")} className="border-border mt-16 border-t pt-8">
        <ul className="flex flex-wrap gap-2">
          {DEPARTMENT_VALUES.filter((value) => value !== department).map((value) => (
            <li key={value}>
              <Link
                href={{ pathname: "/about/[department]", params: { department: value } }}
                className="border-border text-muted-foreground hover:border-primary hover:text-primary inline-flex min-h-11 items-center rounded-lg border px-4 text-sm transition-colors"
              >
                {t(value)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
