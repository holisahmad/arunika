import fs from "node:fs";
import path from "node:path";
import * as mupdf from "mupdf";
import sharp from "sharp";

const TARGET_WIDTH = 1200;
const COVER_WIDTH = 480;
const WEBP_QUALITY = 80;

export function toEbookSlug(fileName) {
  return path
    .basename(fileName)
    .replace(/\.pdf$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildWatermarkSvg(width, height) {
  const brand = (process.env.NEXT_PUBLIC_APP_NAME || "ARUNIKA").trim().toUpperCase();
  const rows = [0.2, 0.45, 0.7, 0.9];
  const texts = rows
    .map((ratio) => {
      const y = Math.round(height * ratio);
      const x = Math.round(width * 0.5);
      return `<text x="${x}" y="${y}" text-anchor="middle" transform="rotate(-24 ${x} ${y})" font-family="Arial, sans-serif" font-weight="700" font-size="${Math.max(
        22,
        Math.round(width * 0.026)
      )}" letter-spacing="4" fill="#991B1B" fill-opacity="0.11">${brand} · BACA SAJA · DOKUMEN TERLINDUNGI</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${texts}</svg>`;
}

/**
 * Mengonversi 1 file PDF + optional cover image menjadi halaman WebP ber-watermark
 * korporat + cover.webp + manifest.json di folder output.
 * @param {{ pdfPath: string, coverPath?: string | null, outRoot?: string, sourceFileName?: string }} opts
 */
export async function convertEbookAssets({
  pdfPath,
  coverPath = null,
  outRoot = path.resolve("storage/ebooks-pages"),
  sourceFileName = path.basename(pdfPath),
}) {
  const slug = toEbookSlug(sourceFileName);
  const outDir = path.join(/*turbopackIgnore: true*/ outRoot, slug);
  const manifestPath = path.join(outDir, "manifest.json");

  fs.mkdirSync(outDir, { recursive: true });
  const pdfBuf = fs.readFileSync(pdfPath);
  const doc = mupdf.Document.openDocument(pdfBuf, "application/pdf");
  const pageCount = doc.countPages();

  if (pageCount < 1) {
    doc.destroy();
    throw new Error("PDF tidak memiliki halaman.");
  }

  let totalBytes = 0;

  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.loadPage(i);
    const bounds = page.getBounds();
    const pageWidth = Math.max(1, bounds[2] - bounds[0]);
    const scale = TARGET_WIDTH / pageWidth;

    const pixmap = page.toPixmap(
      mupdf.Matrix.scale(scale, scale),
      mupdf.ColorSpace.DeviceRGB,
      false,
      true
    );
    const w = pixmap.getWidth();
    const h = pixmap.getHeight();
    const pngBuf = Buffer.from(pixmap.asPNG());
    pixmap.destroy();
    page.destroy();

    const svgOverlay = Buffer.from(buildWatermarkSvg(w, h));
    const pageFileName = `page-${String(i + 1).padStart(3, "0")}.webp`;
    const pageOutPath = path.join(outDir, pageFileName);

    const info = await sharp(pngBuf)
      .composite([{ input: svgOverlay, top: 0, left: 0 }])
      .webp({ quality: WEBP_QUALITY })
      .toFile(pageOutPath);

    totalBytes += info.size;
  }

  doc.destroy();

  let hasCover = false;
  let coverBytes = 0;
  if (coverPath && fs.existsSync(/*turbopackIgnore: true*/ coverPath)) {
    const coverOutPath = path.join(outDir, "cover.webp");
    const cInfo = await sharp(coverPath)
      .resize({ width: COVER_WIDTH, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toFile(coverOutPath);
    hasCover = true;
    coverBytes = cInfo.size;
    totalBytes += coverBytes;
  }

  const manifest = {
    slug,
    sourceFile: sourceFileName,
    pageCount,
    hasCover,
    coverBytes,
    totalBytes,
    generatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return manifest;
}
