import { useToast } from "@sanity/ui";
import { useEffect } from "react";
import type { LayoutProps } from "sanity";

/**
 * iPhone'ların varsayılan fotoğraf biçimi HEIC'i Studio'da yüklenebilir kılar.
 *
 * Chrome ve Firefox HEIC'i gösteremiyor; Studio önizlemesi de görselin her
 * yerde açılması da buna takılıyor. Bu yüzden dosya Sanity'ye gitmeden önce
 * tarayıcıda WebP'ye çevriliyor ve sıradan bir görsel gibi yükleniyor.
 *
 * Neden alan bileşeni değil de pencere düzeyinde dinleyici: Studio dosyaları
 * üç yoldan alıyor — sürükle-bırak, yapıştırma ve dosya seçici. Seçicilerden
 * biri React ağacının dışında, `document.body`'ye eklenen geçici bir input.
 * Üçünü de tek yerden, Sanity'den önce yakalamanın yolu `window` üzerinde
 * capture aşamasında dinlemek. HEIC içeren olay durduruluyor, dosyalar
 * çevrildikten sonra aynı hedefe yeniden gönderiliyor.
 *
 * `sanity.config.ts` → `studio.components.layout` üzerinden bağlı.
 */

const HEIC_TYPE = /^image\/hei[cf](-sequence)?$/i;
// Windows'ta HEIC dosyalarının MIME tipi çoğu zaman boş geliyor.
const HEIC_NAME = /\.hei[cf]$/i;
const QUALITY = 0.9;
const TOAST_ID = "heic-convert";

function isHeic(file: File) {
  return HEIC_TYPE.test(file.type) || HEIC_NAME.test(file.name);
}

async function toWebp(file: File): Promise<File> {
  // ~3 MB'lık WASM; yalnızca HEIC geldiğinde yüklensin.
  const { heicTo } = await import("heic-to");
  // Yön (iPhone'un döndürme bilgisi) çözücü tarafından uygulanmış gelir.
  const bitmap = await heicTo({ blob: file, type: "bitmap" });
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();

  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
  // Safari canvas'tan WebP üretemiyor, sessizce PNG veriyor. Fotoğrafta PNG
  // gereksiz büyük olduğu için o durumda JPEG'e düşülüyor.
  let blob = await encode("image/webp");
  if (blob?.type !== "image/webp") blob = await encode("image/jpeg");
  if (!blob) throw new Error("Canvas görseli kodlayamadı");

  const extension = blob.type === "image/webp" ? "webp" : "jpg";
  const name = `${file.name.replace(/\.[^.]*$/, "")}.${extension}`;
  return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
}

function toDataTransfer(files: File[]) {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer;
}

export function HeicUploadLayout(props: LayoutProps) {
  const toast = useToast();

  useEffect(() => {
    // Yeniden gönderilen olaylar dinleyiciden tekrar geçer; dosyalar artık
    // HEIC olmadığı için zaten bırakılırlar, bu küme yalnızca ek güvence.
    const replayed = new WeakSet<Event>();

    async function convert(files: File[]): Promise<File[] | null> {
      const count = files.filter(isHeic).length;
      toast.push({
        id: TOAST_ID,
        status: "info",
        title:
          count > 1
            ? `${count} HEIC görsel WebP'ye çevriliyor…`
            : "HEIC görsel WebP'ye çevriliyor…",
        duration: 120_000,
      });
      try {
        const converted: File[] = [];
        // Sırayla: WASM çözücü aynı anda birden çok dosyada güvenilir değil.
        for (const file of files) converted.push(isHeic(file) ? await toWebp(file) : file);
        toast.push({
          id: TOAST_ID,
          status: "success",
          title: "Çevrildi, yükleniyor",
          duration: 3000,
        });
        return converted;
      } catch (error) {
        console.error("HEIC dönüştürme hatası", error);
        toast.push({
          id: TOAST_ID,
          status: "error",
          title: "HEIC görsel çevrilemedi",
          description: "Fotoğrafı JPEG olarak dışa aktarıp tekrar yükleyin.",
          closable: true,
        });
        return null;
      }
    }

    function replay(target: EventTarget, event: Event) {
      replayed.add(event);
      target.dispatchEvent(event);
    }

    function onChange(event: Event) {
      const input = event.target;
      if (replayed.has(event) || !(input instanceof HTMLInputElement) || input.type !== "file")
        return;
      const files = Array.from(input.files ?? []);
      if (!files.some(isHeic)) return;

      event.stopImmediatePropagation();
      void convert(files).then((converted) => {
        if (!converted) return;
        input.files = toDataTransfer(converted).files;
        replay(input, new Event("change", { bubbles: true }));
      });
    }

    function onDrop(event: DragEvent) {
      if (replayed.has(event) || !event.dataTransfer) return;
      const files = Array.from(event.dataTransfer.files);
      if (!files.some(isHeic)) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      const { target, clientX, clientY, screenX, screenY } = event;
      void convert(files).then((converted) => {
        if (!converted) return;
        const element =
          target instanceof Node && target.isConnected
            ? target
            : document.elementFromPoint(clientX, clientY);
        if (!element) return;
        replay(
          element,
          new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            composed: true,
            clientX,
            clientY,
            screenX,
            screenY,
            dataTransfer: toDataTransfer(converted),
          }),
        );
      });
    }

    function onPaste(event: ClipboardEvent) {
      if (replayed.has(event) || !event.clipboardData) return;
      const files = Array.from(event.clipboardData.files);
      if (!files.some(isHeic)) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      const { target } = event;
      void convert(files).then((converted) => {
        if (!converted || !(target instanceof Node) || !target.isConnected) return;
        replay(
          target,
          new ClipboardEvent("paste", {
            bubbles: true,
            cancelable: true,
            composed: true,
            clipboardData: toDataTransfer(converted),
          }),
        );
      });
    }

    window.addEventListener("change", onChange, true);
    window.addEventListener("drop", onDrop, true);
    window.addEventListener("paste", onPaste, true);
    return () => {
      window.removeEventListener("change", onChange, true);
      window.removeEventListener("drop", onDrop, true);
      window.removeEventListener("paste", onPaste, true);
    };
  }, [toast]);

  return props.renderDefault(props);
}
