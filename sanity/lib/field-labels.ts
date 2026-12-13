import type { SchemaType } from "sanity";

type MaybeFields = SchemaType & {
  fields?: Array<{ name: string; type: SchemaType }>;
  of?: SchemaType[];
};

/**
 * Patch yolunu ("seo.description", `specs[_key=="ab12"].label`) Studio'daki
 * alan başlıklarına çevirir: "SEO › Meta açıklama". Şemada bulunamayan
 * parçalar alan adıyla gösterilir.
 */
export function fieldLabel(root: SchemaType | undefined, path: string): string {
  const labels: string[] = [];
  let current = root as MaybeFields | undefined;

  for (const segment of path.split(".")) {
    const name = segment.replace(/\[.*$/, "");
    const isArrayItem = segment.includes("[");

    const field = current?.fields?.find((candidate) => candidate.name === name);
    labels.push(field?.type.title ?? name);

    const next = field?.type as MaybeFields | undefined;
    current = isArrayItem ? (next?.of?.[0] as MaybeFields | undefined) : next;
  }

  return labels.join(" › ");
}
