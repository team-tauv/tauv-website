import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Tailwind sınıflarını birleştirir ve çakışanları temizler.
 * cn("px-2", "px-4") -> "px-4"  (son yazan kazanır)
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Teknik değeri ekranda bölünmeyecek biçime getirir:
 * "700x700x500 mm" -> "700×700×500 mm" (rakamlar arası x çarpı işaretine
 * döner, birimden önceki boşluk bölünmez olur). Böylece dar sütunda "mm"
 * tek başına alt satıra düşmüyor. CMS'teki ham veriye dokunmaz.
 */
export function formatSpecValue(value?: string | null) {
  if (!value) return value;
  return value.replace(/(\d)\s*[xX]\s*(?=\d)/g, "$1×").replace(/(\d)\s+(?=[^\d\s]+$)/, "$1 ");
}
