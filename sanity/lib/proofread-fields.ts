/**
 * "Yazımı düzelt" aksiyonunun saf yardımcıları: dokümandaki Türkçe metinleri
 * toplar, düzeltilmiş metinlerden yalnızca seçilenleri Sanity patch'lerine
 * çevirir. Ağ çağrısı ve Studio API'si yok — gezinti mantığı çeviriyle aynı
 * (`translate-fields.ts`), farkı hedef dile değil kaynak dilin kendisine
 * yazması.
 */

import { defaultLocale } from "../../lib/locales";
import {
  collectBlockTexts,
  fillBlockTexts,
  isEmptyValue,
  isIntlArray,
  isKeyed,
  isRecord,
  languageOf,
  type Block,
} from "./translate-fields";

export type ProofreadJob = {
  /** Dizinin yolu: `title`, `seo.description`, `specs[_key=="ab12"].label` */
  path: string;
  /** Düzeltilecek dil öğesinin `_key`i. */
  itemKey: string;
  kind: "text" | "blocks";
  source: string | Block[];
  texts: string[];
};

/** Dokümandaki tüm `internationalizedArray*` alanlarının kaynak dil metinleri. */
export function collectProofreadJobs(
  doc: Record<string, unknown>,
  locale: string = defaultLocale,
): ProofreadJob[] {
  const jobs: ProofreadJob[] = [];

  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      if (isIntlArray(value)) {
        const item = value.find((entry) => languageOf(entry) === locale);
        if (!item || isEmptyValue(item.value)) return;

        if (item._type.endsWith("BlockContentValue")) {
          const blocks = item.value as Block[];
          const texts = collectBlockTexts(blocks);
          if (texts.length > 0) {
            jobs.push({ path, itemKey: item._key, kind: "blocks", source: blocks, texts });
          }
        } else if (typeof item.value === "string") {
          jobs.push({
            path,
            itemKey: item._key,
            kind: "text",
            source: item.value,
            texts: [item.value],
          });
        }
        return;
      }

      value.forEach((item, index) => {
        walk(item, isKeyed(item) ? `${path}[_key=="${item._key}"]` : `${path}[${index}]`);
      });
      return;
    }

    if (isRecord(value)) {
      for (const [key, child] of Object.entries(value)) {
        if (key.startsWith("_")) continue;
        walk(child, path ? `${path}.${key}` : key);
      }
    }
  };

  walk(doc, "");
  return jobs;
}

/** Tek bir değişiklik önerisi: hangi işin kaçıncı metni, eski ve yeni hâli. */
export type ProofreadChange = {
  id: string;
  jobIndex: number;
  textIndex: number;
  path: string;
  before: string;
  after: string;
};

/** Düz sonuç listesini işlere dağıtıp yalnızca gerçekten değişenleri döndürür. */
export function diffProofreadResults(jobs: ProofreadJob[], corrected: string[]): ProofreadChange[] {
  const changes: ProofreadChange[] = [];
  let cursor = 0;

  jobs.forEach((job, jobIndex) => {
    job.texts.forEach((before, textIndex) => {
      const after = corrected[cursor++] ?? before;
      if (after !== before) {
        changes.push({
          id: `${jobIndex}:${textIndex}`,
          jobIndex,
          textIndex,
          path: job.path,
          before,
          after,
        });
      }
    });
  });

  return changes;
}

type SetPatch = { set: Record<string, unknown> };

/**
 * Seçilen değişiklikleri patch'e çevirir. Blok içerikte seçilmeyen span'ler
 * özgün hâliyle kalır; yalnızca en az bir seçili değişikliği olan alanlar
 * yazılır.
 */
export function buildProofreadPatches(
  jobs: ProofreadJob[],
  changes: ProofreadChange[],
  selected: ReadonlySet<string>,
): SetPatch[] {
  const patches: SetPatch[] = [];

  jobs.forEach((job, jobIndex) => {
    const accepted = changes.filter(
      (change) => change.jobIndex === jobIndex && selected.has(change.id),
    );
    if (accepted.length === 0) return;

    const texts = [...job.texts];
    for (const change of accepted) texts[change.textIndex] = change.after;

    const value =
      job.kind === "blocks" ? fillBlockTexts(job.source as Block[], texts) : (texts[0] ?? "");

    patches.push({ set: { [`${job.path}[_key=="${job.itemKey}"].value`]: value } });
  });

  return patches;
}

/**
 * Kelime düzeyinde fark: değişen kelimeleri vurgulamak için. Metinler kısa
 * (bir alan ya da bir span) olduğundan basit LCS yeterli.
 */
export type DiffPart = { text: string; kind: "same" | "removed" | "added" };

export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const n = a.length;
  const m = b.length;

  // Çok uzun metinlerde tablo büyümesin: tek parça olarak göster.
  if (n * m > 250_000) {
    return [
      { text: before, kind: "removed" },
      { text: after, kind: "added" },
    ];
  }

  // LCS uzunlukları, düz dizi olarak: lcs(i, j) = a[i..] ile b[j..] arası.
  const table = new Int32Array((n + 1) * (m + 1));
  const lcs = (i: number, j: number) => table[i * (m + 1) + j] ?? 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * (m + 1) + j] =
        a[i] === b[j] ? lcs(i + 1, j + 1) + 1 : Math.max(lcs(i + 1, j), lcs(i, j + 1));
    }
  }

  const parts: DiffPart[] = [];
  const push = (text: string, kind: DiffPart["kind"]) => {
    const last = parts[parts.length - 1];
    if (last && last.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const wordA = a[i] ?? "";
    const wordB = b[j] ?? "";
    if (wordA === wordB) {
      push(wordA, "same");
      i++;
      j++;
    } else if (lcs(i + 1, j) >= lcs(i, j + 1)) {
      push(wordA, "removed");
      i++;
    } else {
      push(wordB, "added");
      j++;
    }
  }
  for (; i < n; i++) push(a[i] ?? "", "removed");
  for (; j < m; j++) push(b[j] ?? "", "added");

  return parts;
}
