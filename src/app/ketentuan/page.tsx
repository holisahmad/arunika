import React from "react";
import Link from "next/link";
import { BRAND_CONFIG } from "@/config/brand";
import { CURRENT_TERMS_VERSION } from "@/lib/auth-helpers";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";

export default function KetentuanPage() {
  return (
    <PublicShell activeKey="ketentuan" breadcrumb="Ketentuan & Privasi">
      <div className="space-y-5 max-w-3xl">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            DOKUMEN RESMI · VERSI {CURRENT_TERMS_VERSION}
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Ketentuan Penggunaan &amp; Kebijakan Privasi
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Aturan transparan komunitas 3-tahap {BRAND_CONFIG.name}. Berlaku
            efektif sejak 1 Desember 2026.
          </p>
        </div>

        <Card
          padding="lg"
          className="space-y-4 text-xs sm:text-sm text-zinc-700 leading-relaxed"
        >
          <section className="space-y-1.5">
            <h2 className="font-heading font-bold text-base text-zinc-900">
              1. Sistem Antrean FIFO &amp; Simulasi Bersyarat
            </h2>
            <p>
              Penempatan mitra pada pohon jaringan 5-simpul mengikuti urutan
              waktu konfirmasi pembayaran (FIFO global). Perusahaan dapat
              menempatkan posisi promosi yang didanai oleh kas perusahaan untuk
              program pertumbuhan komunitas, yang dapat mengisi antrean jaringan
              serta memicu bonus dan syarat tahap sesuai aturan yang sama.
              Nominal pada Tahap 1, Tahap 2, dan Tahap 3 adalah simulasi
              bersyarat yang bergantung pada keterisian 5 mitra dan pemenuhan
              syarat referral langsung di masing-masing tahap, bukan pendapatan
              yang dijamin.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading font-bold text-base text-zinc-900">
              2. Deposit, Penolakan Bukti, &amp; Biaya Penarikan (WD) 10%
            </h2>
            <p>
              Deposit diverifikasi secara manual oleh Admin Member sesuai nominal
              tagihan beserta kode unik. Apabila bukti transfer ditolak karena
              nominal atau keterangan tidak sesuai, Anda dapat melihat alasan
              penolakan dan mengajukan ulang bukti yang valid. Setiap pengajuan
              penarikan dana (WD) dikenakan biaya admin 10% yang dipotong
              langsung dari nominal pengajuan.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading font-bold text-base text-zinc-900">
              3. Lock Rekening &amp; Status Suspend
            </h2>
            <p>
              Rekening bank atau e-wallet yang sudah dikunci (Bank Lock) bersifat
              mengikat demi keamanan pencairan dana dan hanya dapat diubah melalui
              verifikasi ketat Admin Member. Pelanggaran ketentuan, penyalahgunaan
              sistem, atau aktivitas penipuan dapat mengakibatkan pembekuan WD
              atau penangguhan (suspend) akun.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading font-bold text-base text-zinc-900">
              4. Perpustakaan eBook &amp; Watermark Korporat
            </h2>
            <p>
              Koleksi eBook hanya dapat dibaca langsung di browser tanpa tombol
              unduhan dan dilengkapi watermark korporat {BRAND_CONFIG.name}{" "}
              pada halaman serta penanda tampilan baca. Anggota dilarang
              mendistribusikan ulang, menyalin, atau memperjualbelikan materi
              edukasi di luar platform.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading font-bold text-base text-zinc-900">
              5. Privasi Data, Retensi, &amp; Kontak Bantuan
            </h2>
            <p>
              Data pribadi (email, nomor WhatsApp aktif, kota domisili, dan
              rekening tujuan WD) hanya digunakan untuk keperluan operasional
              komunitas, verifikasi transaksi, audit keamanan, dan layanan
              bantuan resmi. Data disimpan selama akun aktif dan selama
              diperlukan untuk jejak audit transaksi. Jika membutuhkan bantuan,
              hubungi Admin melalui{" "}
              <Link
                href="/help"
                className="font-semibold text-[#991B1B] underline inline-flex items-center min-h-[44px]"
              >
                Pusat Bantuan resmi
              </Link>
              .
            </p>
          </section>

          <div className="pt-3 border-t border-zinc-100 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
            >
              Masuk Akun
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition"
            >
              Kembali ke Pendaftaran
            </Link>
            <Link
              href="/help"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
            >
              Pusat Bantuan
            </Link>
          </div>
        </Card>
      </div>
    </PublicShell>
  );
}
