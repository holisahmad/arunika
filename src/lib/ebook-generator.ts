import path from "node:path";
import { prisma } from "@/lib/prisma";
import {
  EBOOK_PAGES_DIR,
  findSourceCoverPath,
  setEbookProcessStatus,
} from "@/lib/ebook-pages";

const PDF_DIR = path.resolve("storage/ebooks");

/**
 * Menjalankan konversi PDF + cover menjadi WebP di background
 * dan memperbarui status eBook setelah selesai.
 */
export function triggerBackgroundEbookConvert(
  ebookId: string,
  filePath: string
): void {
  setEbookProcessStatus(filePath, "PROCESSING");

  void (async () => {
    try {
      const { convertEbookAssets } = await import(
        "../../scripts/ebook-converter.mjs"
      );
      const pdfPath = path.join(PDF_DIR, path.basename(filePath));
      const coverPath = findSourceCoverPath(filePath);

      await convertEbookAssets({
        pdfPath,
        coverPath,
        outRoot: EBOOK_PAGES_DIR,
        sourceFileName: path.basename(filePath),
      });

      await prisma.ebook.update({
        where: { id: ebookId },
        data: { isActive: true },
      });

      setEbookProcessStatus(filePath, "READY");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal mengonversi eBook.";
      console.error("Background ebook convert error:", err);
      setEbookProcessStatus(filePath, "FAILED", message);
    }
  })();
}
