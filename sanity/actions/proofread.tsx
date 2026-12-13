// Alt yol üzerinden: paketin kök girişi Turbopack'in statik analizinde
// ikonları dışa aktarmıyor (bkz. translate-missing.tsx).
import { SparklesIcon } from "@sanity/icons/Sparkles";
import { Box, Button, Card, Checkbox, Flex, Stack, Text, useToast } from "@sanity/ui";
import { useMemo, useState } from "react";
import {
  useDocumentOperation,
  useSchema,
  type DocumentActionComponent,
  type SanityDocument,
} from "sanity";

import { localeNames, defaultLocale } from "../../lib/locales";
import { fieldLabel } from "../lib/field-labels";
import {
  buildProofreadPatches,
  collectProofreadJobs,
  diffProofreadResults,
  diffWords,
  type ProofreadChange,
  type ProofreadJob,
} from "../lib/proofread-fields";

/**
 * "Yazımı düzelt" doküman aksiyonu.
 *
 * Dokümandaki Türkçe metinleri Gemini'ye gönderir; dönen düzeltmeler hemen
 * yazılmaz, önce eski → yeni listesi olarak gösterilir. Yalnızca işaretli
 * olanlar taslağa yazılır. Yapay zekâ bazen anlamı da değiştirebildiği için
 * onaysız yazma bilerek yok.
 */

async function fetchProofread(texts: string[]): Promise<string[]> {
  const response = await fetch("/api/ai/proofread", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ texts }),
  });

  const payload = (await response.json().catch(() => null)) as {
    texts?: string[];
    error?: string;
  } | null;

  if (!response.ok || !payload?.texts) {
    throw new Error(payload?.error ?? `Düzeltme isteği başarısız (${response.status}).`);
  }
  return payload.texts;
}

function DiffText({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => diffWords(before, after), [before, after]);

  return (
    <Text size={1} style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
      {parts.map((part, index) =>
        part.kind === "same" ? (
          <span key={index}>{part.text}</span>
        ) : part.kind === "removed" ? (
          <del
            key={index}
            style={{
              background: "var(--card-badge-critical-bg-color, #fdecec)",
              color: "var(--card-badge-critical-fg-color, #b3261e)",
            }}
          >
            {part.text}
          </del>
        ) : (
          <ins
            key={index}
            style={{
              background: "var(--card-badge-positive-bg-color, #e6f4ea)",
              color: "var(--card-badge-positive-fg-color, #1e6b34)",
              textDecoration: "none",
            }}
          >
            {part.text}
          </ins>
        ),
      )}
    </Text>
  );
}

type Review = { jobs: ProofreadJob[]; changes: ProofreadChange[] };

export const ProofreadAction: DocumentActionComponent = ({
  id,
  type,
  draft,
  published,
  onComplete,
}) => {
  const { patch } = useDocumentOperation(id, type);
  const toast = useToast();
  const schemaType = useSchema().get(type);
  const [isLoading, setIsLoading] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const doc = (draft ?? published) as SanityDocument | null;
  const jobs = useMemo(() => (doc ? collectProofreadJobs(doc) : []), [doc]);

  const close = () => {
    setReview(null);
    onComplete();
  };

  const toggle = (changeId: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(changeId)) next.delete(changeId);
      else next.add(changeId);
      return next;
    });

  const apply = () => {
    if (!review) return;
    const patches = buildProofreadPatches(review.jobs, review.changes, selected);
    if (patches.length > 0) patch.execute(patches);
    toast.push({
      status: "success",
      title: `${selected.size} düzeltme taslağa yazıldı`,
      description:
        "Yayınlamadan önce gözden geçirin. Çevirileri güncellemek için çeviri aksiyonunu yeniden çalıştırabilirsiniz.",
    });
    close();
  };

  const sourceName = localeNames[defaultLocale];

  return {
    label: isLoading ? "Denetleniyor…" : "Yazımı düzelt",
    icon: SparklesIcon,
    disabled: isLoading || jobs.length === 0,
    title:
      jobs.length === 0
        ? `Denetlenecek ${sourceName} metin yok`
        : `${sourceName} metinlerde yazım ve noktalama denetimi · ${jobs.length} alan`,
    onHandle: async () => {
      setIsLoading(true);
      try {
        const snapshot = jobs;
        const corrected = await fetchProofread(snapshot.flatMap((job) => job.texts));
        const changes = diffProofreadResults(snapshot, corrected);

        if (changes.length === 0) {
          toast.push({ status: "info", title: "Düzeltilecek bir şey bulunamadı" });
          onComplete();
          return;
        }

        setSelected(new Set(changes.map((change) => change.id)));
        setReview({ jobs: snapshot, changes });
      } catch (error) {
        toast.push({
          status: "error",
          title: "Yazım denetimi başarısız",
          description: error instanceof Error ? error.message : "Bilinmeyen hata.",
        });
        onComplete();
      } finally {
        setIsLoading(false);
      }
    },
    dialog: review
      ? {
          type: "dialog",
          width: "medium",
          header: `Yazım düzeltmeleri (${review.changes.length})`,
          onClose: close,
          content: (
            <Stack space={3}>
              <Text size={1} muted>
                Kırmızı kaldırılacak, yeşil eklenecek kısım. Uygulamak istemediklerinizin işaretini
                kaldırın.
              </Text>
              {review.changes.map((change) => (
                <Card
                  key={change.id}
                  padding={3}
                  radius={2}
                  border
                  tone={selected.has(change.id) ? "default" : "transparent"}
                >
                  <Flex gap={3} align="flex-start">
                    <Box paddingTop={1}>
                      <Checkbox
                        checked={selected.has(change.id)}
                        onChange={() => toggle(change.id)}
                        aria-label="Bu düzeltmeyi uygula"
                      />
                    </Box>
                    <Stack space={2} flex={1}>
                      <Text size={0} muted weight="medium">
                        {fieldLabel(schemaType, change.path)}
                      </Text>
                      <DiffText before={change.before} after={change.after} />
                    </Stack>
                  </Flex>
                </Card>
              ))}
            </Stack>
          ),
          footer: (
            <Flex justify="flex-end" gap={2}>
              <Button mode="ghost" text="Vazgeç" onClick={close} />
              <Button
                tone="primary"
                text={`Seçilenleri uygula (${selected.size})`}
                disabled={selected.size === 0}
                onClick={apply}
              />
            </Flex>
          ),
        }
      : null,
  };
};
