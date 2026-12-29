import sharp from "sharp";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

/**
 * Validasi magic bytes (file signature) agar file berbahaya (.exe, .php, .sh, .svg, .html)
 * yang di-rename menjadi .jpg/.jpeg/.png/.webp langsung ditolak sebelum diproses.
 */
export function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;

  // JPEG: FF D8 FF
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;

  // WebP: RIFF....WEBP
  const isWebp =
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";

  return isJpeg || isPng || isWebp;
}

/**
 * Memvalidasi file gambar asli (magic bytes + metadata sharp + anti-decompression-bomb),
 * lalu melakukan re-encode bersih ke format WebP (menghapus metadata/EXIF & payload tersembunyi).
 */
export async function sanitizeAndCompressToWebp(
  inputBuf: Buffer
): Promise<Buffer> {
  if (inputBuf.length === 0) {
    throw new Error("File gambar kosong.");
  }
  if (inputBuf.length > MAX_FILE_BYTES) {
    throw new Error("Ukuran gambar maksimal 5 MB.");
  }
  if (!hasValidImageMagicBytes(inputBuf)) {
    throw new Error(
      "File ditolak: bukan gambar valid (hanya mendukung JPEG, PNG, atau WebP asli)."
    );
  }

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(inputBuf, { limitInputPixels: 40_000_000 }).metadata();
  } catch {
    throw new Error("File gambar rusak atau tidak dapat diproses.");
  }

  if (
    !meta.format ||
    !ALLOWED_FORMATS.has(meta.format) ||
    !meta.width ||
    !meta.height ||
    meta.width <= 0 ||
    meta.height <= 0
  ) {
    throw new Error("Format gambar tidak diizinkan.");
  }

  // Re-encode penuh ke WebP tanpa metadata EXIF agar payload polyglot musnah
  return sharp(inputBuf, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 1280, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}
