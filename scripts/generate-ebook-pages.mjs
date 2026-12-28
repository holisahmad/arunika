import fs from "node:fs";
import path from "node:path";
import { convertEbookAssets } from "./ebook-converter.mjs";

const PDF_DIR = path.resolve("storage/ebooks");
const COVER_SRC_DIR = path.resolve("docs/ebook");
const OUT_ROOT = path.resolve("storage/ebooks-pages");

const force = process.argv.includes("--force");

function toSlug(fileName) {
  return path
    .basename(fileName)
    .replace(/\.pdf$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function findMatchingCoverPng(pdfFileName) {
  if (!fs.existsSync(COVER_SRC_DIR)) return null;
  const base = path.basename(pdfFileName).replace(/\.pdf$/i, "").toLowerCase();
  const entries = fs.readdirSync(COVER_SRC_DIR);
  const match = entries.find((f) => {
    const ext = path.extname(f).toLowerCase();
    if (ext !== ".png" && ext !== ".jpg" && ext !== ".jpeg" && ext !== ".webp") {
      return false;
    }
    return path.basename(f, ext).toLowerCase() === base;
  });
  return match ? path.join(COVER_SRC_DIR, match) : null;
}

async function main() {
  if (!fs.existsSync(PDF_DIR)) {
    console.error(`Folder PDF tidak ditemukan: ${PDF_DIR}`);
    process.exit(1);
  }

  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const pdfs = fs
    .readdirSync(PDF_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();

  const start = Date.now();
  let generated = 0;
  let skipped = 0;
  let totalPages = 0;
  let totalBytes = 0;
  let totalCoverBytes = 0;

  for (const pdf of pdfs) {
    const slug = toSlug(pdf);
    const manifestPath = path.join(OUT_ROOT, slug, "manifest.json");

    let manifest;
    if (!force && fs.existsSync(manifestPath)) {
      manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      skipped += 1;
      console.log(`[SKIP] ${slug} (${manifest.pageCount} hal)`);
    } else {
      const pdfPath = path.join(PDF_DIR, pdf);
      const coverSrc = findMatchingCoverPng(pdf);
      manifest = await convertEbookAssets({
        pdfPath,
        coverPath: coverSrc,
        outRoot: OUT_ROOT,
        sourceFileName: pdf,
      });
      generated += 1;
      console.log(
        `[OK]   ${slug}: ${manifest.pageCount} hal, ${(
          manifest.totalBytes / 1024
        ).toFixed(1)} KB`
      );
    }

    totalPages += manifest.pageCount;
    totalBytes += manifest.totalBytes;
    totalCoverBytes += manifest.coverBytes || 0;
  }

  const elapsedSec = ((Date.now() - start) / 1000).toFixed(2);
  const avgPageKb =
    totalPages > 0
      ? ((totalBytes - totalCoverBytes) / totalPages / 1024).toFixed(1)
      : "0";

  console.log("\n=== RINGKASAN GENERATE EBOOK ===");
  console.log(`Renderer        : mupdf (WASM) + sharp (WebP)`);
  console.log(`Diproses        : ${generated} baru, ${skipped} dilewati`);
  console.log(`Total halaman   : ${totalPages} halaman`);
  console.log(
    `Total ukuran    : ${(totalBytes / 1024 / 1024).toFixed(2)} MB (termasuk cover ${(
      totalCoverBytes / 1024
    ).toFixed(1)} KB)`
  );
  console.log(`Rata-rata/hal   : ${avgPageKb} KB`);
  console.log(`Waktu proses    : ${elapsedSec} detik`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
