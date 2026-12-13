/**
 * schema.org yapılandırılmış verisini <script type="application/ld+json">
 * olarak basar. `<` kaçırılıyor: CMS'ten gelen bir metin "</script>" içerirse
 * etiketi erkenden kapatıp sayfaya HTML enjekte edemesin (Next'in önerisi).
 */
export function JsonLd({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
