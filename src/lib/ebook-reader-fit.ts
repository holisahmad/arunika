export type ReaderFitMode = "page" | "width";

export interface ReaderBoxInput {
  viewportW: number;
  viewportH: number;
  naturalW: number;
  naturalH: number;
  fitMode: ReaderFitMode;
  zoomScale: number;
}

/**
 * Menghitung ukuran render halaman eBook secara presisi untuk rasio portrait maupun landscape.
 * - "page" (Pas Halaman): seluruh halaman muat utuh di viewport antara header dan footer.
 * - "width" (Lebar Penuh): memakai lebar area baca dan mengizinkan scroll vertikal penuh.
 */
export function computeReaderPageBox({
  viewportW,
  viewportH,
  naturalW,
  naturalH,
  fitMode,
  zoomScale,
}: ReaderBoxInput): { width: number; height: number } {
  const safeVw = Math.max(1, viewportW);
  const safeVh = Math.max(1, viewportH);
  const safeNw = Math.max(1, naturalW);
  const safeNh = Math.max(1, naturalH);

  const baseScale =
    fitMode === "page"
      ? Math.min(safeVw / safeNw, safeVh / safeNh)
      : safeVw / safeNw;

  const finalScale = baseScale * Math.max(1, zoomScale);

  return {
    width: Math.max(1, Math.floor(safeNw * finalScale)),
    height: Math.max(1, Math.floor(safeNh * finalScale)),
  };
}
