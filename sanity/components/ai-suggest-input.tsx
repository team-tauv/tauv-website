// Alt yol üzerinden: paketin kök girişi Turbopack'in statik analizinde
// ikonları dışa aktarmıyor (bkz. actions/translate-missing.tsx).
import { SparklesIcon } from "@sanity/icons/Sparkles";
import { Box, Button, Card, Flex, Stack, Text } from "@sanity/ui";
import { useState } from "react";
import {
  insert,
  set,
  setIfMissing,
  useClient,
  useFormValue,
  type InputProps,
  type Path,
} from "sanity";

import { defaultLocale } from "../../lib/locales";
import { collectProofreadJobs } from "../lib/proofread-fields";
import { isRecord } from "../lib/translate-fields";

/**
 * Belirli alanların altına "Öneri üret" düğmesi ekleyen form girişi.
 *
 * - Haber özeti (`excerpt`) ve SEO açıklaması (`seo.description`):
 *   dokümanın Türkçe içeriğinden Türkçe metin önerir.
 * - Görsellerin alternatif metni (`alt`): görseli Gemini'ye gösterip
 *   açıklama önerir.
 *
 * Öneri alana doğrudan yazılmaz; önce gösterilir, "Kullan" denirse yazılır.
 * Diğer diller için "Eksik çevirileri doldur" aksiyonu kullanılır.
 *
 * `sanity.config.ts` → `form.components.input` üzerinden tüm alanlara bağlı;
 * görev bulunamayan alanlarda varsayılan girişi aynen döndürür.
 */

type Task = "excerpt" | "seoDescription" | "altText";

const BUTTON_TEXT: Record<Task, string> = {
  excerpt: "Özet öner",
  seoDescription: "Meta açıklama öner",
  altText: "Görselden alternatif metin öner",
};

/** Karakter sınırı: yalnızca bilgi için gösterilir, metni kesmez. */
const CHAR_HINT: Partial<Record<Task, [number, number]>> = {
  seoDescription: [140, 160],
  altText: [0, 125],
  excerpt: [0, 280],
};

const MAX_CONTENT_CHARS = 20_000;

function fieldNames(path: Path): string[] {
  return path.filter((segment): segment is string => typeof segment === "string");
}

function resolveTask(props: InputProps): Task | null {
  const names = fieldNames(props.path);
  const last = names[names.length - 1];
  const typeName = props.schemaType.name;
  const isIntl =
    typeName === "internationalizedArrayText" || typeName === "internationalizedArrayString";

  if (isIntl && names.length === 1 && last === "excerpt") return "excerpt";
  if (isIntl && last === "description" && names[names.length - 2] === "seo")
    return "seoDescription";
  if (props.schemaType.jsonType === "string" && last === "alt") return "altText";
  return null;
}

type Doc = Record<string, unknown>;

/** Dokümanın başlığı: çok dilli `title`ın Türkçesi ya da düz `name`. */
function documentTitle(doc: Doc | undefined): string | undefined {
  if (!doc) return undefined;
  const title = doc.title;
  if (Array.isArray(title)) {
    const tr = title.find((item) => isRecord(item) && item.language === defaultLocale);
    if (isRecord(tr) && typeof tr.value === "string") return tr.value;
  }
  if (typeof title === "string") return title;
  if (typeof doc.name === "string") return doc.name;
  return undefined;
}

/** Öneriye bağlam olarak giden Türkçe içerik: SEO alanları ve alanın kendisi hariç. */
function documentContent(doc: Doc | undefined, ownPath: string): string {
  if (!doc) return "";
  return collectProofreadJobs(doc)
    .filter((job) => !job.path.startsWith("seo") && job.path !== ownPath)
    .flatMap((job) => job.texts)
    .join("\n")
    .slice(0, MAX_CONTENT_CHARS);
}

/** `image-<id>-<w>x<h>-<ext>` referansından CDN adresi. */
function imageUrlFromRef(ref: string, projectId: string, dataset: string): string | null {
  const match = /^image-([a-f0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref);
  if (!match) return null;
  const [, id, size, ext] = match;
  return `https://cdn.sanity.io/images/${projectId}/${dataset}/${id}-${size}.${ext}`;
}

async function requestSuggestion(body: Record<string, unknown>): Promise<string> {
  const response = await fetch("/api/ai/suggest", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as {
    text?: string;
    error?: string;
  } | null;
  if (!response.ok || !payload?.text) {
    throw new Error(payload?.error ?? `Öneri isteği başarısız (${response.status}).`);
  }
  return payload.text;
}

function randomKey(): string {
  return Math.random().toString(36).slice(2, 14);
}

function SuggestField({ task, ...props }: InputProps & { task: Task }) {
  const doc = useFormValue([]) as Doc | undefined;
  const parent = useFormValue(props.path.slice(0, -1)) as Doc | undefined;
  const { projectId, dataset } = useClient({ apiVersion: "2025-08-15" }).config();

  const [isLoading, setIsLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ownPath = fieldNames(props.path).join(".");
  const assetRef =
    task === "altText" && isRecord(parent?.asset) && typeof parent.asset._ref === "string"
      ? parent.asset._ref
      : null;

  const generate = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const imageUrl =
        assetRef && projectId && dataset ? imageUrlFromRef(assetRef, projectId, dataset) : null;
      if (task === "altText" && !imageUrl) throw new Error("Önce bir görsel yükleyin.");

      const text = await requestSuggestion({
        task,
        title: documentTitle(doc),
        ...(task === "altText" ? { imageUrl } : { content: documentContent(doc, ownPath) }),
      });
      setSuggestion(text);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Bilinmeyen hata.");
    } finally {
      setIsLoading(false);
    }
  };

  const accept = () => {
    if (!suggestion) return;

    if (task === "altText") {
      props.onChange(set(suggestion));
    } else {
      // Çok dilli dizi: Türkçe öğe varsa değerini değiştir, yoksa ekle.
      const items = (Array.isArray(props.value) ? props.value : []) as Doc[];
      const trItem = items.find(
        (item) => item.language === defaultLocale || item._key === defaultLocale,
      );
      if (trItem && typeof trItem._key === "string") {
        props.onChange(set(suggestion, [{ _key: trItem._key }, "value"]));
      } else {
        props.onChange([
          setIfMissing([]),
          insert(
            [
              {
                _type: `${props.schemaType.name}Value`,
                _key: randomKey(),
                language: defaultLocale,
                value: suggestion,
              },
            ],
            "after",
            [-1],
          ),
        ]);
      }
    }
    setSuggestion(null);
  };

  const hint = CHAR_HINT[task];
  const length = suggestion?.length ?? 0;
  const outOfRange = hint ? length < hint[0] || length > hint[1] : false;
  const disabled = props.readOnly || (task === "altText" && !assetRef);

  return (
    <Stack space={2}>
      {props.renderDefault(props)}

      {suggestion ? (
        <Card padding={3} radius={2} border tone="primary">
          <Stack space={3}>
            <Text size={1} style={{ whiteSpace: "pre-wrap" }}>
              {suggestion}
            </Text>
            <Flex align="center" justify="space-between" gap={2} wrap="wrap">
              <Text size={0} muted>
                {length} karakter
                {hint && outOfRange
                  ? ` · önerilen ${hint[0] ? `${hint[0]}–` : "en fazla "}${hint[1]}`
                  : ""}
              </Text>
              <Flex gap={2}>
                <Button
                  mode="bleed"
                  text="Vazgeç"
                  fontSize={1}
                  onClick={() => setSuggestion(null)}
                />
                <Button
                  mode="ghost"
                  text="Yeniden üret"
                  fontSize={1}
                  loading={isLoading}
                  onClick={generate}
                />
                <Button tone="primary" text="Kullan" fontSize={1} onClick={accept} />
              </Flex>
            </Flex>
          </Stack>
        </Card>
      ) : (
        <Flex align="center" gap={3} wrap="wrap">
          <Button
            mode="ghost"
            icon={SparklesIcon}
            text={BUTTON_TEXT[task]}
            fontSize={1}
            padding={2}
            loading={isLoading}
            disabled={disabled}
            onClick={generate}
          />
          {error ? (
            <Box flex={1}>
              <Text size={1} style={{ color: "var(--card-badge-critical-fg-color, #b3261e)" }}>
                {error}
              </Text>
            </Box>
          ) : null}
        </Flex>
      )}
    </Stack>
  );
}

export function AiSuggestInput(props: InputProps) {
  const task = resolveTask(props);
  if (!task) return props.renderDefault(props);
  return <SuggestField {...props} task={task} />;
}
