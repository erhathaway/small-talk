/**
 * Some PDFs give us a text baseline but no trustworthy character height.
 * Use the first cited fragment only to point to the approximate line. Its
 * width might include other fields, so never draw a box around those words.
 */
import { z } from "zod";

// The saved index also contains text extracted from the whole page.
// Parsing through this schema strips it before a provider downloads geometry.
export const pageIndex = z.object({
  geometry: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  fragments: z.array(
    z.object({
      id: z.string(),
      bounds: z
        .object({
          x: z.number().nonnegative(),
          width: z.number().positive(),
          y: z.number().nonnegative(),
          height: z.number().positive(),
        })
        .nullish(),
    }),
  ),
});

export function approximateRow(input: unknown, page: number, index: number) {
  const parsed = pageIndex.safeParse(input);
  if (!parsed.success) return;
  const { geometry, fragments } = parsed.data;
  const box = fragments.find((item) => item.id === `${page}.${index}`)?.bounds;
  if (
    !box ||
    box.x + box.width > geometry.width ||
    box.y + box.height > geometry.height
  )
    return;
  return {
    // Center a zoomed view on the cited column even when shading the whole row.
    center: (box.x + box.width / 2) / geometry.width,
    x: 0,
    y: box.y / geometry.height,
    width: 1,
    height: box.height / geometry.height,
  };
}
