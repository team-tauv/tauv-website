import { defineArrayMember, defineField, defineType } from "sanity";

export const competition = defineType({
  name: "competition",
  title: "Yarışma",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Yarışma adı",
      type: "string",
      description: 'Özel isim, çevrilmez. Örn. "TEKNOFEST 2025", "TAC Challenge 2024".',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "organizer",
      title: "Düzenleyen",
      type: "string",
    }),
    defineField({
      name: "year",
      title: "Yıl",
      type: "number",
      validation: (rule) =>
        rule
          .required()
          .integer()
          .min(2010)
          .max(new Date().getFullYear() + 2),
    }),
    defineField({
      name: "date",
      title: "Başlangıç tarihi",
      type: "date",
      description:
        "Zaman çizelgesinde sıralama için. Tek günlükse ya da gün bilinmiyorsa yalnızca bunu " +
        "doldurun (gün bilinmiyorsa ayın ilk günü yeter); sitede ay ve yıl gösterilir.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "endDate",
      title: "Bitiş tarihi",
      type: "date",
      description:
        'Birden fazla gün süren yarışmalar için. Doluysa sitede aralık gösterilir: "12–16 Eylül 2026".',
      validation: (rule) =>
        rule.custom((endDate, context) => {
          const start = (context.parent as { date?: string } | undefined)?.date;
          if (!endDate || !start) return true;
          // ISO tarih dizgeleri (YYYY-MM-DD) sözlük sırasıyla kronolojik.
          return endDate >= start ? true : "Bitiş tarihi başlangıç tarihinden önce olamaz.";
        }),
    }),
    defineField({
      name: "location",
      title: "Konum",
      type: "internationalizedArrayString",
      description: 'Örn. "İstanbul, Türkiye" / "Istanbul, Türkiye".',
    }),
    defineField({
      name: "result",
      title: "Sonuç / Derece",
      type: "internationalizedArrayString",
      description: 'Örn. "Türkiye 3.sü" / "3rd in Türkiye". Boş bırakılabilir.',
    }),
    defineField({
      name: "rank",
      title: "Sıralama",
      type: "number",
      description: "Sayısal derece (1, 2, 3…). Rozet göstermek için kullanılır, isteğe bağlı.",
    }),
    defineField({
      name: "targeted",
      title: "Bu sezon hedefleniyor",
      type: "boolean",
      description:
        "Açıkken ana sayfadaki 'Sezon Hedeflerimiz' bölümünde gösterilir. " +
        "Yarışma bittiğinde kapatıp sonuç alanlarını doldurmak yeterli.",
      initialValue: false,
    }),
    defineField({
      name: "goal",
      title: "Hedefimiz",
      type: "internationalizedArrayText",
      description:
        "Bu yarışmada neyi hedefliyoruz? Ana sayfadaki hedef kartında gösterilen 1–2 cümle.",
      hidden: ({ parent }) => !parent?.targeted,
    }),
    defineField({
      name: "description",
      title: "Açıklama",
      type: "internationalizedArrayBlockContent",
    }),
    defineField({
      name: "coverImage",
      title: "Görsel",
      type: "image",
      options: { hotspot: true },
      fields: [{ name: "alt", type: "string", title: "Alternatif metin" }],
    }),
    defineField({
      name: "vehiclesUsed",
      title: "Katılan araçlar",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "vehicle" }] })],
    }),
    defineField({
      name: "technicalReport",
      title: "Teknik rapor (PDF)",
      type: "file",
      options: { accept: ".pdf" },
    }),
    defineField({
      name: "certificate",
      title: "Sertifika / Başarı belgesi",
      type: "image",
      options: { hotspot: true },
    }),
  ],
  orderings: [
    {
      title: "Tarih (yeniden eskiye)",
      name: "dateDesc",
      by: [{ field: "date", direction: "desc" }],
    },
  ],
  preview: {
    select: {
      title: "name",
      date: "date",
      rank: "rank",
      targeted: "targeted",
      media: "coverImage",
    },
    prepare({ title, date, rank, targeted, media }) {
      const year = date ? new Date(date as string).getFullYear() : "—";
      return {
        title: rank ? `${title} — ${rank}.` : title,
        subtitle: targeted ? `${year} · Hedef` : String(year),
        media,
      };
    },
  },
});
