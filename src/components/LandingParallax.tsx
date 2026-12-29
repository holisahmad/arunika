import React from "react";
import Link from "next/link";
import { BRAND_CONFIG } from "@/config/brand";
import { buildStarterCopy, formatWaMeNumber } from "@/lib/auth-helpers";
import { ArunikaLogo } from "./ui/ArunikaLogo";
import { Card, DarkCard, StatCard } from "./ui/Card";
import { HeroProductShowcase } from "./HeroProductShowcase";
import type { LandingPublicData } from "@/lib/landing-data";

interface LandingParallaxProps {
  referrer?: {
    username: string;
    fullName: string;
    waNumber: string;
    referralCode: string;
  } | null;
  publicData: LandingPublicData;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function LandingParallax({
  referrer,
  publicData,
}: LandingParallaxProps) {
  const waTarget = formatWaMeNumber(
    referrer?.waNumber,
    BRAND_CONFIG.supportWhatsappDefault
  );
  const waHref = `https://wa.me/${waTarget}?text=${encodeURIComponent(
    `Halo, saya tertarik bergabung di ${BRAND_CONFIG.name}${
      referrer
        ? ` melalui undangan ${referrer.fullName} (@${referrer.username})`
        : ""
    }. Mohon penjelasannya.`
  )}`;

  const registerHref = referrer
    ? `/register?ref=${encodeURIComponent(referrer.referralCode)}`
    : "/register";
  const starterCopy = buildStarterCopy(publicData.starters.length);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 overflow-x-hidden">
      {/* COMPACT PROMOTIONAL TOPBAR (No sidebar, no bottom-nav) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0">
            <ArunikaLogo size="md" showText tone="dark" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600">
            <a href="#cara-kerja" className="hover:text-[#991B1B] transition">
              Cara Kerja
            </a>
            <a href="#simulasi" className="hover:text-[#991B1B] transition">
              Simulasi
            </a>
            <a href="#ebook" className="hover:text-[#991B1B] transition">
              eBook
            </a>
            <Link href="/help" className="hover:text-[#991B1B] transition">
              Bantuan
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-xs sm:text-sm font-semibold text-zinc-800 transition"
            >
              Masuk
            </Link>
            <Link
              href={registerHref}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs sm:text-sm font-semibold text-white transition"
            >
              Daftar
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 md:py-10 space-y-6 md:space-y-8">
        {/* HERO SECTION: PRODUCT PROOF + SUBTLE PARALLAX */}
        <section className="rounded-3xl bg-gradient-to-br from-[#991B1B] via-[#881616] to-[#7F1D1D] text-white p-6 sm:p-8 lg:p-12 shadow-sm">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-red-200">
                KOMUNITAS / SIKLUS 3 TAHAP
              </div>

              <h1 className="font-heading text-3xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.15] tracking-tight">
                Kenali jaringan.
                <br />
                Pahami setiap tahap.
              </h1>

              <p className="text-sm sm:text-base text-red-100/90 leading-relaxed max-w-xl">
                Komunitas 3-tahap dengan antrean FIFO yang tercatat, syarat
                referral yang jelas, rincian saldo terpisah, dan akses eBook
                eksklusif yang bisa Anda periksa sejak awal.
              </p>

              {/* REFERRER IDENTITY BADGE */}
              {referrer && (
                <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#7F1D1D]/80 border border-white/20">
                  <div className="w-8 h-8 rounded-full bg-white text-[#991B1B] font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(referrer.fullName)}
                  </div>
                  <div className="text-xs leading-tight">
                    <div className="text-red-200">Diajak oleh</div>
                    <div className="font-semibold text-white">
                      {referrer.fullName}{" "}
                      <span className="font-mono text-red-200">
                        (@{referrer.username})
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  href={registerHref}
                  className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-xl bg-white text-[#991B1B] font-bold text-sm hover:bg-red-50 transition active:scale-[0.98]"
                >
                  Daftar Sekarang
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] border border-white/25 text-white font-bold text-sm transition active:scale-[0.98]"
                >
                  Konsultasi WhatsApp
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroProductShowcase starters={publicData.starters} />
            </div>
          </div>
        </section>

        {/* HONEST STATS OR VERIFIED SYSTEM FACTS */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 md:gap-4">
          {publicData.useSystemFactsFallback ? (
            <>
              <StatCard
                label="Kapasitas Jaringan"
                value="5 Mitra"
                subtitle="Per parent tiap tahap"
              />
              <StatCard
                label="Struktur Siklus"
                value="3 Tahap"
                subtitle="Antrean global FIFO tercatat"
              />
              <StatCard
                label="Perpustakaan Digital"
                value={`${publicData.activeEbookCount} eBook`}
                subtitle="Kuota fase 20 / 30 / 50 judul"
              />
            </>
          ) : (
            <>
              <StatCard
                label="Member aktif"
                value={publicData.memberCount.toLocaleString("id-ID")}
                subtitle="Terdaftar di komunitas"
              />
              <StatCard
                label="Kota"
                value={publicData.cityCount.toLocaleString("id-ID")}
                subtitle="Sebaran domisili member"
              />
              <StatCard
                label="eBook aktif"
                value={`${publicData.activeEbookCount} Judul`}
                subtitle="Kuota fase 20 / 30 / 50"
              />
            </>
          )}
        </section>

        {/* 01 / CARA KERJA */}
        <section id="cara-kerja" className="scroll-mt-20">
          <Card padding="lg" className="space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
              01 / CARA KERJA
            </div>
            <h2 className="font-heading text-xl md:text-2xl font-extrabold text-zinc-900">
              Lima mitra di setiap tahap
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed max-w-3xl">
              Antrean global memakai FIFO berdasarkan waktu konfirmasi
              pembayaran. Satu parent menampung maksimal 5 member, tanpa mitra
              ganda.
            </p>
            <div className="grid grid-cols-5 gap-2.5 pt-1 max-w-2xl">
              {["01", "02", "03", "04", "05"].map((n) => (
                <div
                  key={n}
                  className="py-2.5 rounded-full bg-red-50 border border-red-100 text-center font-mono text-xs font-bold text-[#991B1B]"
                >
                  {n}
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* 02 / SIMULASI */}
        <section id="simulasi" className="scroll-mt-20">
          <Card padding="lg" className="space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
              02 / SIMULASI
            </div>
            <h2 className="font-heading text-xl md:text-2xl font-extrabold text-zinc-900">
              Pahami angka sebelum bergabung
            </h2>
            <p className="text-sm text-zinc-600">
              Nominal tahap berikut adalah simulasi bersyarat, bukan pendapatan
              yang dijamin.
            </p>

            <div className="flex items-center justify-between pt-2 pb-2 border-b border-zinc-100">
              <span className="text-sm font-semibold text-zinc-700">
                Deposit awal
              </span>
              <span className="font-mono tabular-nums font-bold text-base text-[#991B1B]">
                Rp555.666 (termasuk biaya bank bawaan Rp5.000 + contoh kode unik 666)
              </span>
            </div>

            <div className="grid md:grid-cols-3 gap-3.5">
              {[
                {
                  stage: "Tahap 1",
                  amount: "Rp2.000.000",
                  req: "5 member Tahap 1 + minimal 1 referral langsung membayar untuk naik.",
                  line1: "Rp1.000.000 siap WD",
                  line2: "Rp1.000.000 terkunci",
                },
                {
                  stage: "Tahap 2",
                  amount: "Rp5.000.000",
                  req: "5 member Tahap 2 + minimal 2 referral langsung aktif pada siklus berjalan untuk naik.",
                  line1: "Rp2.500.000 siap WD",
                  line2: "Rp2.500.000 terkunci",
                },
                {
                  stage: "Tahap 3",
                  amount: "Rp12.500.000",
                  req: "5 member Tahap 3. WD mensyaratkan minimal 5 referral Tahap 1.",
                  line1: "Rp12.500.000 siap WD",
                  line2: "Reset setelah syarat terpenuhi",
                },
              ].map((item) => (
                <div
                  key={item.stage}
                  className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-4 space-y-2"
                >
                  <div className="text-xs font-bold text-[#991B1B]">
                    {item.stage}
                  </div>
                  <div className="font-mono tabular-nums font-bold text-xl text-zinc-900">
                    {item.amount}
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {item.req}
                  </p>
                  <div className="pt-1 space-y-0.5 text-xs font-mono tabular-nums text-zinc-800">
                    <div className="font-semibold">{item.line1}</div>
                    <div className="text-zinc-500">{item.line2}</div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-zinc-500">
              Setelah reset, saldo WD dan akses eBook tetap ada. Deposit ulang
              diperlukan untuk mengaktifkan siklus baru. Biaya WD 10%.
            </p>
          </Card>
        </section>

        {/* 03 & 04: PERPUSTAKAAN + EBOOK STARTER GRATIS */}
        <section id="ebook" className="scroll-mt-20 grid lg:grid-cols-12 gap-4">
          <DarkCard padding="lg" className="lg:col-span-5 flex flex-col justify-between space-y-3">
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                03 / PERPUSTAKAAN
              </div>
              <h3 className="font-heading text-xl font-bold text-white">
                Baca langsung di {BRAND_CONFIG.name}
              </h3>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                Kuota Fase 1/2/3: 20 / 30 / 50 eBook. Dokumen ber-watermark,
                tanpa unduhan, dan akses tetap aktif setelah reset.
              </p>
            </div>
            <div className="pt-2 text-xs text-zinc-400">
              Total katalog aktif saat ini:{" "}
              <strong className="text-white font-mono">
                {publicData.activeEbookCount} judul
              </strong>
            </div>
          </DarkCard>

          <Card padding="lg" className="lg:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  04 / EBOOK STARTER GRATIS
                </div>
                <h3 className="font-heading text-xl font-bold text-zinc-900 mt-0.5">
                  {starterCopy.headline}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {starterCopy.subline}
                </p>
              </div>
              <Link
                href={registerHref}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shrink-0 transition"
              >
                Daftar &amp; Mulai
              </Link>
            </div>

            {publicData.starters.length === 0 ? (
              <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-4 text-xs text-zinc-600">
                Belum ada judul eBook Starter yang ditandai aktif saat ini. Anda
                tetap dapat mendaftar gratis dan memantau katalog saat sudah
                tersedia.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {publicData.starters.map((book) => (
                  <div
                    key={book.id}
                    className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3 flex items-center gap-3"
                  >
                    {book.coverUrl ? (
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        loading="lazy"
                        className="w-14 h-20 object-cover rounded-lg border border-zinc-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-20 rounded-lg bg-[#991B1B] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                        Starter
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-red-50 text-[#991B1B] text-[10px] font-semibold">
                        Starter 30 Hari
                      </span>
                      <div className="font-heading font-bold text-xs sm:text-sm text-zinc-900 line-clamp-2 leading-snug">
                        {book.title}
                      </div>
                      {book.pageCount > 0 && (
                        <div className="text-[11px] font-mono text-zinc-500">
                          {book.pageCount} halaman
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>

        {/* FAQ RINGKAS */}
        <Card padding="lg" className="space-y-4">
          <h2 className="font-heading text-lg font-bold text-zinc-900">
            Pertanyaan yang sering diajukan
          </h2>
          <div className="grid md:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="font-semibold text-zinc-900">
                Apakah bisa langsung menarik saldo?
              </div>
              <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                Saldo referral dapat ditarik kapan saja. Saldo siklus mengikuti
                syarat tahap dan biaya WD 10%.
              </p>
            </div>
            <div>
              <div className="font-semibold text-zinc-900">
                Bagaimana jika bukti transfer ditolak?
              </div>
              <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                Baca alasan penolakan di menu Deposit, lalu kirim ulang bukti
                yang jelas sesuai nominal tagihan.
              </p>
            </div>
          </div>
        </Card>

        {/* MAROON FOOTER */}
        <footer className="rounded-2xl bg-[#7F1D1D] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="font-heading font-bold text-sm">
            {BRAND_CONFIG.name}{" "}
            <span className="font-normal text-red-200">
              /{" "}
              {referrer
                ? `Referral @${referrer.username}`
                : "Komunitas 3-Tahap"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-red-100">
            <Link href="/ketentuan" className="inline-flex items-center min-h-[44px] hover:underline">
              Ketentuan
            </Link>
            <span>·</span>
            <Link href="/help" className="inline-flex items-center min-h-[44px] hover:underline">
              Pusat bantuan
            </Link>
            <span>·</span>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] hover:underline"
            >
              Konsultasi WhatsApp
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
