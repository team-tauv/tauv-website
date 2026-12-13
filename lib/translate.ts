import { assertStringArray, generateJson } from "./gemini";
import { localeNames, type Locale } from "./locales";

/**
 * Sunucu tarafı çeviri. Yalnızca `app/api/translate/route.ts` çağırır —
 * Gemini anahtarı tarayıcıya sızmasın diye burası hiçbir istemci kodundan
 * import edilmemeli. Model çağrısı `lib/gemini.ts`'te.
 */

/** Tek istekte gönderilen metin sayısı. Uzun dokümanlar parçalara bölünür. */
const BATCH_SIZE = 60;

export const MAX_CHARS = 40_000;

/**
 * Modelin dokümanın bağlamını bilmesi çeviri kalitesini belirgin biçimde
 * değiştiriyor: "araç" burada "vehicle", "takım" "team", "kart" bir arayüz
 * öğesi. Terim listesi de bu yüzden var.
 */
function buildPrompt(texts: string[], target: Locale): string {
  const targetName = localeNames[target];

  return [
    `You translate website content for TAUV, the unmanned underwater systems team of the Turkish-German University (Türk-Alman Üniversitesi), from Turkish into ${targetName}.`,
    "",
    "Rules:",
    `- Return exactly ${texts.length} translations, in the same order as the input.`,
    "- Translate each item independently. An item may be a sentence fragment from rich text; keep it a fragment.",
    "- Keep the tone professional, concise and factual, as on an engineering team's website.",
    "- Do not translate proper nouns: TAUV, vehicle names, sponsor names, competition names (TEKNOFEST, TAC Challenge, RoboSub), university department names in their official form.",
    `- "Türk-Alman Üniversitesi" is rendered as ${
      target === "de" ? '"Türkisch-Deutsche Universität"' : '"Turkish-German University"'
    }.`,
    "- Keep numbers, units, punctuation, capitalisation style, and leading/trailing whitespace.",
    "- Never add explanations, notes or quotation marks around the output.",
    "",
    "Input (JSON array of Turkish strings):",
    JSON.stringify(texts),
  ].join("\n");
}

async function requestTranslations(texts: string[], target: Locale): Promise<string[]> {
  const result = await generateJson<unknown>({
    parts: [{ text: buildPrompt(texts, target) }],
    schema: { type: "array", items: { type: "string" } },
  });
  return assertStringArray(result, texts.length);
}

/** Metinleri sırayı koruyarak hedef dile çevirir. */
export async function translateTexts(texts: string[], target: Locale): Promise<string[]> {
  const results: string[] = [];

  for (let index = 0; index < texts.length; index += BATCH_SIZE) {
    const batch = texts.slice(index, index + BATCH_SIZE);
    results.push(...(await requestTranslations(batch, target)));
  }

  return results;
}
