/**
 * Helper murni (client & server) untuk menghasilkan judul dan sinopsis awal
 * dari nama file PDF, sejalan dengan scripts/import-ebooks.mjs.
 */
export function formatEbookTitle(filename: string): string {
  const base = filename.replace(/\.pdf$/i, "");
  return base
    .replace(/_LON_ALONE/gi, "")
    .replace(/_REVISI_HALAMAN_JUDUL/gi, "")
    .replace(/_REVISI_FINAL/gi, "")
    .replace(/_REVISI/gi, "")
    .replace(/_Absolute_Media/gi, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function buildEbookSynopsis(title: string): string {
  const cleanTitle = title.trim() || "Materi Komunitas";
  return `Panduan praktis dan materi edukasi eksklusif mengenai "${cleanTitle}". Disusun untuk membantu anggota komunitas memahami strategi, manajemen risiko, dan pengambilan keputusan yang terukur.`;
}
