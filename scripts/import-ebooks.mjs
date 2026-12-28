import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SOURCE_DIR = path.resolve("docs/ebook");
const STORAGE_DIR = path.resolve("storage/ebooks");

function formatTitle(filename) {
  const base = filename.replace(/\.pdf$/i, "");
  return base
    .replace(/_LON_ALONE/gi, "")
    .replace(/_REVISI_HALAMAN_JUDUL/gi, "")
    .replace(/_REVISI_FINAL/gi, "")
    .replace(/_REVISI/gi, "")
    .replace(/_Absolute_Media/gi, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildSynopsis(title) {
  return `Panduan praktis dan materi edukasi eksklusif mengenai "${title}". Disusun untuk membantu anggota komunitas memahami strategi, manajemen risiko, dan pengambilan keputusan yang terukur.`;
}

async function main() {
  if (!fs.existsSync(SOURCE_DIR)) {
    console.error(`Folder sumber tidak ditemukan: ${SOURCE_DIR}`);
    process.exit(1);
  }

  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  const files = fs
    .readdirSync(SOURCE_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();

  let imported = 0;
  let skipped = 0;

  for (const file of files) {
    const srcPath = path.join(SOURCE_DIR, file);
    const destPath = path.join(STORAGE_DIR, file);
    fs.copyFileSync(srcPath, destPath);

    const existing = await prisma.ebook.findFirst({
      where: { filePath: file },
      select: { id: true },
    });

    if (existing) {
      skipped += 1;
      continue;
    }

    const title = formatTitle(file);
    await prisma.ebook.create({
      data: {
        title,
        synopsis: buildSynopsis(title),
        filePath: file,
        coverWebpUrl: "/images/ebook-cover-default.webp",
        isActive: true,
      },
    });
    imported += 1;
    console.log(`Imported: ${title}`);
  }

  const total = await prisma.ebook.count({ where: { isActive: true } });
  console.log(
    `Selesai: ${imported} eBook baru ditambahkan, ${skipped} sudah ada. Total katalog aktif: ${total} eBook.`
  );
  console.log(
    "Catatan: Jalankan `npm run ebooks:generate-pages` untuk mengonversi halaman PDF dan cover ke WebP ber-watermark korporat."
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
