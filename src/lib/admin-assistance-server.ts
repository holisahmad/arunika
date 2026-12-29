import crypto from "node:crypto";

const READABLE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Menghasilkan password sementara yang mudah dibaca/diketik dari WhatsApp
 * (tanpa karakter membingungkan 0/O/1/I/l) menggunakan crypto.randomInt di server.
 */
export function generateReadableTempPassword(): string {
  const part = (len: number) => {
    let out = "";
    for (let i = 0; i < len; i++) {
      out += READABLE_ALPHABET[crypto.randomInt(0, READABLE_ALPHABET.length)];
    }
    return out;
  };
  return `ARN-${part(4)}-${part(4)}`;
}
