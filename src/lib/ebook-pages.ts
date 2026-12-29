import fs from "node:fs";
import path from "node:path";

export const EBOOK_PAGES_DIR = path.resolve("storage/ebooks-pages");

export interface EbookManifest {
  slug: string;
  sourceFile: string;
  pageCount: number;
  hasCover: boolean;
  totalBytes: number;
  generatedAt: string;
}

export type EbookProcessState = "PROCESSING" | "READY" | "FAILED";

export interface EbookStatusFile {
  status: EbookProcessState;
  error?: string;
  updatedAt: string;
}

export function getEbookSlug(filePath: string): string {
  const base = path.basename(filePath).replace(/\.pdf$/i, "");
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getEbookDir(filePath: string): string {
  return path.join(EBOOK_PAGES_DIR, getEbookSlug(filePath));
}

export function getEbookManifest(filePath: string): EbookManifest | null {
  const manifestPath = path.join(getEbookDir(filePath), "manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8")) as EbookManifest;
  } catch {
    return null;
  }
}

export function getEbookProcessStatus(filePath: string): EbookStatusFile {
  const dir = getEbookDir(filePath);
  const statusPath = path.join(dir, "status.json");
  if (fs.existsSync(statusPath)) {
    try {
      return JSON.parse(fs.readFileSync(statusPath, "utf8")) as EbookStatusFile;
    } catch {
      // Fallback below
    }
  }
  const manifest = getEbookManifest(filePath);
  if (manifest && manifest.pageCount > 0) {
    return { status: "READY", updatedAt: manifest.generatedAt };
  }
  return { status: "FAILED", error: "Belum dikonversi ke WebP.", updatedAt: "" };
}

export function setEbookProcessStatus(
  filePath: string,
  status: EbookProcessState,
  error?: string
): void {
  const dir = getEbookDir(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const payload: EbookStatusFile = {
    status,
    ...(error ? { error } : {}),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "status.json"), JSON.stringify(payload, null, 2));
}

export function getEbookPagePath(filePath: string, pageNumber: number): string | null {
  const fileName = `page-${String(pageNumber).padStart(3, "0")}.webp`;
  const fullPath = path.join(getEbookDir(filePath), fileName);
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function getEbookCoverPath(filePath: string): string | null {
  const fullPath = path.join(getEbookDir(filePath), "cover.webp");
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function findSourceCoverPath(filePath: string): string | null {
  const dir = getEbookDir(filePath);
  if (!fs.existsSync(dir)) return null;
  const match = fs
    .readdirSync(dir)
    .find((f) => f.startsWith("source-cover."));
  return match ? path.join(/*turbopackIgnore: true*/ dir, match) : null;
}
