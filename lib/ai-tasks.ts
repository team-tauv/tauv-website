import { AiError, assertStringArray, generateJson, type Part } from "./gemini";

/**
 * Studio'daki yazım düzeltme ve öneri düğmelerinin sunucu tarafı.
 * Yalnızca `app/api/ai/*` uç noktaları import eder.
 */

const TEAM_CONTEXT =
  "TAUV is the unmanned underwater systems (AUV/ROV) student team of the Turkish-German University (Türk-Alman Üniversitesi) in Istanbul. It competes in TEKNOFEST and TAC Challenge.";

/* ------------------------------ Yazım düzeltme ------------------------------ */

const PROOFREAD_BATCH = 60;
export const PROOFREAD_MAX_CHARS = 40_000;

function proofreadPrompt(texts: string[]): string {
  return [
    `You are a careful Turkish copy editor for the website of TAUV. ${TEAM_CONTEXT}`,
    "",
    "Proofread each Turkish string below. Rules:",
    `- Return exactly ${texts.length} strings, in the same order as the input.`,
    "- Fix only spelling (TDK Yazım Kılavuzu), punctuation, capitalisation errors, typos, wrong suffixes, separate/attached writing of 'de/da', 'ki', 'mi', and clear grammar mistakes.",
    "- Do NOT rephrase, shorten, expand, or change the tone, word choice, or meaning. If a sentence is correct, return it character-for-character unchanged.",
    "- Keep proper nouns, product and vehicle names, competition names, numbers, units and URLs exactly as written.",
    "- An item may be a sentence fragment from rich text (text split around bold/links); keep it a fragment and keep its leading/trailing whitespace.",
    "- Never add explanations, notes or quotation marks.",
    "",
    "Input (JSON array of strings):",
    JSON.stringify(texts),
  ].join("\n");
}

/** Metinleri düzeltir; değişiklik gerekmeyenler aynen geri döner. */
export async function proofreadTexts(texts: string[]): Promise<string[]> {
  const results: string[] = [];

  for (let index = 0; index < texts.length; index += PROOFREAD_BATCH) {
    const batch = texts.slice(index, index + PROOFREAD_BATCH);
    const result = await generateJson<unknown>({
      parts: [{ text: proofreadPrompt(batch) }],
      schema: { type: "array", items: { type: "string" } },
    });
    results.push(...assertStringArray(result, batch.length));
  }

  return results;
}

/* -------------------------------- Öneriler --------------------------------- */

export const SUGGEST_TASKS = ["excerpt", "seoDescription", "altText"] as const;
export type SuggestTask = (typeof SUGGEST_TASKS)[number];

export type SuggestInput = {
  task: SuggestTask;
  /** Dokümanın başlığı ya da adı — bağlam için. */
  title?: string;
  /** Dokümanın Türkçe metin içeriği, düz metin olarak. */
  content?: string;
  /** Yalnızca altText için: Sanity CDN'deki görselin adresi. */
  imageUrl?: string;
};

const TASK_RULES: Record<SuggestTask, string[]> = {
  excerpt: [
    "Write a Turkish summary (özet) of this news post for cards and social sharing.",
    "2–3 sentences, at most 280 characters. Plain, factual, engaging; no hashtags, no emoji, no clickbait.",
    "Use only facts present in the content.",
  ],
  seoDescription: [
    "Write a Turkish meta description for search results.",
    "Between 140 and 160 characters, one or two sentences. Mention what the page is about and TAUV naturally.",
    "Use only facts present in the content; no keyword stuffing, no quotation marks.",
  ],
  altText: [
    "Write Turkish alternative text (alt) for this image for screen-reader users.",
    "One sentence, at most 125 characters. Describe what is visible and relevant to the page; do not start with 'Görsel' or 'Fotoğraf'.",
    "Do not guess people's names or identities unless they are given in the context.",
  ],
};

/** Görsel yalnızca bu projenin Sanity CDN'inden alınır — başka adres kabul edilmez. */
function allowedImagePrefix(): string {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
  return `https://cdn.sanity.io/images/${projectId}/${dataset}/`;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function fetchImagePart(imageUrl: string): Promise<Part> {
  if (!imageUrl.startsWith(allowedImagePrefix())) {
    throw new AiError("Yalnızca bu projenin Sanity görselleri kullanılabilir.", 400);
  }

  // CDN'den küçültülmüş JPEG iste: hem kota hem hız için yeterli çözünürlük.
  const url = new URL(imageUrl);
  url.search = "";
  url.searchParams.set("w", "1024");
  url.searchParams.set("fm", "jpg");

  const response = await fetch(url);
  if (!response.ok) throw new AiError(`Görsel alınamadı (${response.status}).`, 502);

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > MAX_IMAGE_BYTES) throw new AiError("Görsel çok büyük.", 413);

  return { inlineData: { mimeType: "image/jpeg", data: buffer.toString("base64") } };
}

export const SUGGEST_MAX_CHARS = 20_000;

/** Tek bir alan için Türkçe öneri üretir. */
export async function suggestText(input: SuggestInput): Promise<string> {
  const { task, title, content, imageUrl } = input;

  if (task === "altText" && !imageUrl) {
    throw new AiError("Önce bir görsel yükleyin.", 400);
  }
  if (task !== "altText" && !content?.trim()) {
    throw new AiError("Öneri için önce Türkçe içerik yazın.", 400);
  }

  const prompt = [
    `You write content for the website of TAUV. ${TEAM_CONTEXT}`,
    "",
    ...TASK_RULES[task],
    "Return only the text, in Turkish, without quotation marks.",
    "",
    title ? `Page title: ${title}` : "",
    content ? `Page content:\n${content}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const parts: Part[] = [{ text: prompt }];
  if (task === "altText" && imageUrl) parts.push(await fetchImagePart(imageUrl));

  const result = await generateJson<unknown>({
    parts,
    schema: { type: "string" },
  });

  if (typeof result !== "string" || result.trim() === "") {
    throw new AiError("Yapay zekâ servisi boş öneri döndürdü.", 502);
  }

  return result.trim().replace(/^["“]|["”]$/g, "");
}
