import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const PUBLIC_DIR = path.resolve("public");
const IMG_DIR = path.join(PUBLIC_DIR, "images");

fs.mkdirSync(IMG_DIR, { recursive: true });

// 1. Logo SVG (Perisai / Simpul 5-Titik Merah Ruby ARUNIKA)
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="redGrad" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#EF4444"/>
      <stop offset="55%" stop-color="#DC2626"/>
      <stop offset="100%" stop-color="#7F1D1D"/>
    </linearGradient>
    <linearGradient id="shine" x1="120" y1="80" x2="380" y2="420" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#redGrad)"/>
  <rect x="20" y="20" width="472" height="472" rx="100" stroke="url(#shine)" stroke-width="4"/>
  <!-- 5-Node Network Pentagon + Rising Core -->
  <path d="M256 108L392 206L340 366H172L120 206L256 108Z" stroke="#FFFFFF" stroke-width="20" stroke-linejoin="round" fill="none" opacity="0.92"/>
  <path d="M256 168L318 286H194L256 168Z" fill="#FFFFFF" opacity="0.96"/>
  <circle cx="256" cy="108" r="22" fill="#FFFFFF"/>
  <circle cx="392" cy="206" r="20" fill="#FEE2E2"/>
  <circle cx="340" cy="366" r="20" fill="#FEE2E2"/>
  <circle cx="172" cy="366" r="20" fill="#FEE2E2"/>
  <circle cx="120" cy="206" r="20" fill="#FEE2E2"/>
</svg>`;

fs.writeFileSync(path.join(IMG_DIR, "logo.svg"), logoSvg, "utf8");

// 2. Hero Parallax Banner SVG -> WebP (Ringan & Tajam)
const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 640" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1200" y2="640" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#450A0A"/>
      <stop offset="50%" stop-color="#991B1B"/>
      <stop offset="100%" stop-color="#DC2626"/>
    </linearGradient>
    <radialGradient id="glow" cx="75%" cy="30%" r="55%">
      <stop offset="0%" stop-color="#F87171" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#450A0A" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="640" fill="url(#bg)"/>
  <rect width="1200" height="640" fill="url(#glow)"/>
  <g stroke="#FCA5A5" stroke-opacity="0.18" stroke-width="1.5">
    <circle cx="920" cy="240" r="220"/>
    <circle cx="920" cy="240" r="150"/>
    <circle cx="920" cy="240" r="80"/>
    <line x1="700" y1="240" x2="1140" y2="240"/>
    <line x1="920" y1="20" x2="920" y2="460"/>
  </g>
  <g fill="#FFFFFF" fill-opacity="0.85">
    <circle cx="920" cy="90" r="8"/>
    <circle cx="1062" cy="194" r="7"/>
    <circle cx="1008" cy="360" r="7"/>
    <circle cx="832" cy="360" r="7"/>
    <circle cx="778" cy="194" r="7"/>
  </g>
</svg>`;

// 3. Default eBook Cover SVG -> WebP
const ebookCoverSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" fill="none">
  <defs>
    <linearGradient id="cov" x1="0" y1="0" x2="400" y2="560" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#7F1D1D"/>
      <stop offset="100%" stop-color="#18181B"/>
    </linearGradient>
  </defs>
  <rect width="400" height="560" rx="20" fill="url(#cov)"/>
  <rect x="24" y="24" width="352" height="512" rx="14" stroke="#EF4444" stroke-opacity="0.45" stroke-width="2"/>
  <path d="M200 150L280 210L250 304H150L120 210L200 150Z" stroke="#FCA5A5" stroke-width="6" fill="none"/>
  <circle cx="200" cy="235" r="24" fill="#DC2626"/>
</svg>`;

async function run() {
  const logoBuf = Buffer.from(logoSvg);

  await sharp(logoBuf).resize(256, 256).webp({ quality: 88 }).toFile(path.join(IMG_DIR, "logo.webp"));
  await sharp(logoBuf).resize(192, 192).webp({ quality: 88 }).toFile(path.join(IMG_DIR, "icon-192.webp"));
  await sharp(logoBuf).resize(512, 512).webp({ quality: 88 }).toFile(path.join(IMG_DIR, "icon-512.webp"));
  await sharp(logoBuf).resize(192, 192).png().toFile(path.join(PUBLIC_DIR, "icon-192.png"));
  await sharp(logoBuf).resize(512, 512).png().toFile(path.join(PUBLIC_DIR, "icon-512.png"));
  await sharp(logoBuf).resize(180, 180).png().toFile(path.join(PUBLIC_DIR, "apple-touch-icon.png"));
  await sharp(logoBuf).resize(32, 32).png().toFile(path.join(PUBLIC_DIR, "favicon.png"));

  await sharp(Buffer.from(heroSvg)).resize(1200, 640).webp({ quality: 82 }).toFile(path.join(IMG_DIR, "hero-parallax.webp"));
  await sharp(Buffer.from(ebookCoverSvg)).resize(400, 560).webp({ quality: 84 }).toFile(path.join(IMG_DIR, "ebook-cover-default.webp"));

  console.log("Generated WebP & PNG brand assets in public/ and public/images/");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
