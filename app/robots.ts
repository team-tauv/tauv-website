import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Studio kimlik doğrulama arkasında ama yine de dizine girmesin —
      // arama sonucunda "TAUV İçerik Yönetimi" görünmesinin anlamı yok.
      // /api/ yalnızca form ve Studio uç noktaları; taranacak içerik yok.
      disallow: ["/studio", "/api/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
