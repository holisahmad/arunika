import { BRAND_CONFIG } from "@/config/brand";

export interface PresentationSlide {
  id: string;
  number: number;
  eyebrow: string;
  title: string;
  summary: string;
  points: string[];
  honestNote?: string;
}

export interface MarketingTemplate {
  id: string;
  title: string;
  channel: string;
  body: string;
}

export interface ObjectionItem {
  id: string;
  question: string;
  answer: string;
}

export function canAccessCorporatePresentation(role?: string | null): boolean {
  return (
    role === "COMPANY_MAIN" ||
    role === "ADMIN_MEMBER" ||
    role === "DEVELOPER"
  );
}

export const PRESENTATION_SLIDES: PresentationSlide[] = [
  {
    id: "apa-itu-arunika",
    number: 1,
    eyebrow: "PENGENALAN SISTEM",
    title: `Apa itu ${BRAND_CONFIG.name}?`,
    summary:
      "Platform edukasi digital berbasis perpustakaan eBook yang dipadukan dengan sistem komunitas 3 tahap berbasis antrean FIFO transparan.",
    points: [
      "Fokus utama: akses literasi & edukasi digital praktis melalui eBook terkurasi.",
      "Sistem komunitas 3 tahap dirancang dengan aturan tertulis, bukan janji pasif.",
      "Setiap transaksi deposit dan penarikan dana (WD) diverifikasi dan dicatat dalam audit log.",
    ],
    honestNote:
      "Potensi pengembangan jaringan bergantung pada pertumbuhan komunitas dan pemenuhan syarat sistem; tidak ada jaminan penghasilan tetap.",
  },
  {
    id: "cara-kerja-fifo",
    number: 2,
    eyebrow: "MEKANISME KOMUNITAS",
    title: "Cara Kerja 3 Tahap & Antrean FIFO 5 Mitra",
    summary:
      "Setiap member yang terverifikasi masuk antrean global First-In First-Out (FIFO) dengan kapasitas 5 mitra per tahap.",
    points: [
      "Tahap 1, Tahap 2, dan Tahap 3 masing-masing memiliki 5 mitra member di bawah posisi antrean Anda.",
      "Penempatan mitra mengikuti urutan konfirmasi pembayaran FIFO global, bukan siapa yang mengajak.",
      "Untuk naik tahap, mitra 5 member harus terisi dan syarat referral langsung tiap tahap harus terpenuhi.",
    ],
    honestNote:
      "Referral langsung memberikan bonus referral, namun tidak otomatis masuk langsung ke mitra di bawah Anda karena pohon mengikuti antrean FIFO global.",
  },
  {
    id: "transparansi-biaya",
    number: 3,
    eyebrow: "TRANSPARANSI BIAYA & SYARAT",
    title: "Biaya Aktivasi, Bonus Referral & Biaya WD",
    summary:
      "Seluruh komponen biaya dan syarat penarikan disampaikan di awal tanpa biaya tersembunyi.",
    points: [
      "Deposit aktivasi siklus: Rp500.000 (pendaftaran) + Rp50.000 (aktivasi) + biaya layanan/bank (bawaan Rp5.000, sesuai pengaturan aktif) + kode unik 3 digit (contoh total Rp555.666).",
      "Metode pembayaran mendukung kanal otomatis (QRIS / Virtual Account) maupun transfer manual yang diverifikasi Admin sesuai pengaturan aktif.",
      "Bonus referral langsung: Rp100.000 setiap kali member yang Anda ajak menyelesaikan deposit Tahap 1 terverifikasi.",
      "Syarat referral naik tahap/WD siklus: Tahap 1 min. 1 referral, Tahap 2 min. 2 referral, Tahap 3 min. 5 referral langsung aktif pada siklus berjalan sebelum reset siklus.",
      "Penarikan dana (WD): biaya admin 10% ditambah biaya bank transfer (bawaan Rp5.000, sesuai pengaturan aktif) ditampilkan transparan sebelum pengajuan, dan WD minimal Rp2.000.000 melewati verifikasi dua tahap (maker-checker).",
    ],
    honestNote:
      "Simulasi potensi hingga Rp16 juta+ per siklus adalah simulasi bersyarat bila 5 mitra dan syarat referral terpenuhi, bukan janji tanggal atau nominal pasti.",
  },
  {
    id: "perpustakaan-ebook",
    number: 4,
    eyebrow: "PRODUK EDUKASI",
    title: "eBook Starter & Kuota Bertahap (20 / 30 / 50)",
    summary:
      "Setiap akun mendapatkan akses baca langsung di browser tanpa perlu mengunduh file mentah.",
    points: [
      "Akun baru (belum aktivasi): langsung mendapat akses gratis 2 eBook Starter selama 30 hari sejak pendaftaran.",
      "Setelah aktivasi Tahap 1: kuota terbuka 20 eBook (2 Starter termasuk dalam kuota Fase 1).",
      "Naik ke Tahap 2 membuka kuota hingga 30 eBook, dan Tahap 3 hingga 50 eBook.",
      "Akses eBook yang sudah dialokasikan tetap aktif meskipun siklus mengalami reset.",
    ],
  },
  {
    id: "keamanan-sistem",
    number: 5,
    eyebrow: "KEAMANAN & KONTROL",
    title: "Rekening Terkunci, Watermark & Audit Terpusat",
    summary:
      "Perlindungan berlapis untuk menjaga keamanan akun member dan integritas materi digital.",
    points: [
      "Lock Rekening: rekening tujuan WD dikunci atas nama pemilik akun; perubahan memerlukan verifikasi bukti Admin + masa tunggu WD 24 jam.",
      "eBook Read-Only Ber-Watermark: halaman disajikan sebagai gambar terproteksi dengan watermark korporat & overlay @username tanpa tombol unduh.",
      "Bantuan Admin Terverifikasi: lupa password dibantu via WhatsApp resmi Admin/Leader dengan password sementara 24 jam yang wajib diganti saat login.",
      "Seluruh persetujuan deposit, WD, dan kontrol sistem tercatat pada audit log.",
    ],
  },
  {
    id: "cara-mulai",
    number: 6,
    eyebrow: "LANGKAH MEMULAI",
    title: `5 Langkah Mulai Bergabung di ${BRAND_CONFIG.name}`,
    summary:
      "Proses pendaftaran hingga mulai berbagi tautan referral dibuat ringkas dan dipandu oleh checklist di Beranda.",
    points: [
      "1. Daftar gratis melalui link referral pengajak Anda (isi nama, username, WhatsApp aktif, dan kota).",
      "2. Baca 2 eBook Starter gratis (berlaku 30 hari) untuk memahami konsep dan strategi komunitas.",
      "3. Kunci rekening tujuan WD Anda di menu Profil & Rekening.",
      "4. Lakukan deposit aktivasi sesuai tagihan berkode unik, lalu unggah bukti transfer di menu Deposit.",
      "5. Setelah disetujui Admin, pantau antrean 5-mitra dan bagikan landing referral pribadi Anda.",
    ],
  },
  {
    id: "faq-keberatan",
    number: 7,
    eyebrow: "TANYA JAWAB & KOMITMEN JUJUR",
    title: "Pertanyaan Umum & Penegasan Risiko",
    summary:
      "Menjawab keraguan calon member dengan fakta sistem yang terbuka dan bertanggung jawab.",
    points: [
      "Apakah ada jaminan waktu balik modal? Tidak ada jaminan tanggal pasti; kecepatan bergantung pada laju pertumbuhan member aktif di antrean FIFO dan pemenuhan syarat referral.",
      "Apakah wajib mengajak orang? Untuk menarik saldo siklus di tiap tahap, sistem mewajibkan syarat referral langsung (1 / 2 / 5 referral).",
      "Apakah saldo & eBook hilang setelah Tahap 3 reset? Tidak. Saldo siap WD dan koleksi eBook Anda tetap tersimpan.",
      "Bagaimana jika ada kendala? Gunakan Pusat Bantuan & Ruang Chat Admin di dalam aplikasi.",
    ],
  },
];

export const OBJECTION_ANSWERS: ObjectionItem[] = [
  {
    id: "jaminan-hasil",
    question: "Apakah penghasilan atau waktu pencairan dijamin pasti?",
    answer:
      `Tidak. ${BRAND_CONFIG.name} tidak menjanjikan penghasilan pasif atau tanggal pencairan pasti. Seluruh simulasi tahap bergantung pada pertumbuhan komunitas di antrean FIFO dan pemenuhan syarat referral masing-masing tahap.`,
  },
  {
    id: "perbedaan-fifo",
    question: "Kalau saya ajak teman, apakah langsung mengisi mitra di bawah saya?",
    answer:
      "Tidak selalu. Bonus referral Rp100.000 langsung masuk ke Saldo Referral Anda saat teman Anda terverifikasi, sedangkan penempatan mitra di pohon mengikuti antrean FIFO global.",
  },
  {
    id: "kenapa-fee-wd",
    question: "Mengapa ada biaya admin WD 10%?",
    answer:
      "Biaya admin 10% digunakan untuk operasional sistem dan ditampilkan secara transparan sebelum Anda menekan tombol ajukan WD.",
  },
  {
    id: "sebelum-deposit",
    question: "Bisakah lihat dulu isi materinya sebelum bayar deposit?",
    answer:
      "Bisa. Akun yang baru mendaftar langsung bisa membaca 2 eBook Starter pilihan secara gratis selama 30 hari sebelum memutuskan aktivasi Tahap 1.",
  },
];

export function buildMarketingTemplates(params: {
  fullName?: string;
  username?: string;
  referralUrl: string;
}): MarketingTemplate[] {
  const senderName = params.fullName?.trim() || `Tim ${BRAND_CONFIG.name}`;
  const handle = params.username ? `@${params.username}` : `member ${BRAND_CONFIG.name}`;
  const link = params.referralUrl;

  return [
    {
      id: "wa-intro",
      title: "WhatsApp Perkenalan Singkat",
      channel: "WhatsApp",
      body: `Halo, saya ${senderName} (${handle}).\n\nKalau Anda sedang mencari bacaan edukasi digital sekaligus komunitas bertahap yang aturannya transparan, Anda bisa cek ${BRAND_CONFIG.name}.\n\nDaftar akunnya gratis dulu, dan langsung dapat akses 2 eBook Starter selama 30 hari sebelum memutuskan aktivasi:\n${link}\n\nCatatan jujur: sistem ini bukan janji hasil instan—semua berjalan sesuai antrean FIFO dan syarat tiap tahap. Kalau mau tanya-tanya dulu, silakan balas pesan ini ya.`,
    },
    {
      id: "wa-followup",
      title: "WhatsApp Tindak Lanjut",
      channel: "WhatsApp",
      body: `Halo, izin menindaklanjuti info ${BRAND_CONFIG.name} kemarin.\n\nApakah sudah sempat cek halaman penjelasannya atau baca 2 eBook Starter gratisnya?\n\nKalau ingin daftar dan mencoba akses starter 30 hari tanpa biaya dulu, ini tautan pendaftarannya:\n${link}\n\nJika ada bagian soal biaya aktivasi, antrean FIFO 5-mitra, atau syarat tahap yang masih perlu diperjelas, saya siap bantu jelaskan apa adanya.`,
    },
    {
      id: "social-caption",
      title: "Caption Media Sosial",
      channel: "Instagram / Facebook / TikTok",
      body: `Belajar pelan-pelan lewat perpustakaan eBook digital + ekosistem komunitas yang alurnya transparan.\n\nDi ${BRAND_CONFIG.name}:\n• Daftar gratis, langsung coba baca 2 eBook Starter selama 30 hari\n• Aturan biaya & syarat tahap terbuka sejak awal\n• Tanpa tombol unduh ilegal, baca nyaman langsung dari browser\n\nPelajari cara kerjanya dengan kepala dingin sebelum memutuskan aktivasi:\n${link}\n\n*Hasil dan perkembangan bergantung pada aktivitas serta pemenuhan syarat sistem.`,
    },
    {
      id: "offline-1min",
      title: "Naskah Presentasi Offline (1 Menit)",
      channel: "Tatap Muka / Zoom Singkat",
      body: `"Singkatnya, ${BRAND_CONFIG.name} adalah platform perpustakaan eBook edukasi yang dipadukan dengan sistem komunitas 3 tahap berbasis antrean FIFO 5 mitra.\n\nYang bikin nyaman, sebelum bayar aktivasi pun siapa saja bisa daftar gratis dan langsung membaca 2 eBook Starter selama 30 hari. Kalau cocok dan ingin lanjut, biaya aktivasi awalnya transparan (Rp500.000 + Rp50.000 + biaya layanan/bank bawaan Rp5.000 sesuai pengaturan aktif + kode unik), dan setiap tahap punya syarat referral yang jelas—tidak ada janji hasil instan tanpa aktivitas.\n\nKalau tertarik melihat detail skemanya, silakan scan atau buka link referral saya di ${link}."`,
    },
    {
      id: "offline-5min",
      title: "Naskah Presentasi Offline (5 Menit)",
      channel: "Presentasi Lengkap",
      body: `1. Pembuka (1 menit): Perkenalkan ${BRAND_CONFIG.name} sebagai platform edukasi eBook digital yang terbuka soal mekanisme komunitasnya.\n2. Produk & Starter (1 menit): Jelaskan bahwa pendaftar gratis langsung mendapat 2 eBook Starter selama 30 hari, lalu kuota bertambah menjadi 20 / 30 / 50 judul di Fase 1 / 2 / 3.\n3. Cara Kerja & Biaya (1,5 menit): Terangkan antrean FIFO 5 mitra per tahap, biaya aktivasi Rp500.000 + Rp50.000 + biaya bank bawaan Rp5.000 (sesuai pengaturan aktif) + kode unik 3 digit melalui kanal manual/QRIS/VA yang aktif, bonus referral Rp100.000, serta biaya WD (admin 10% + biaya bank bawaan Rp5.000, dan verifikasi dua tahap untuk WD minimal Rp2.000.000).\n4. Keamanan & Penegasan Jujur (1 menit): Tegaskan fitur kunci rekening (cooldown 24 jam pasca-unlock), watermark eBook, dan bahwa simulasi pertumbuhan bergantung pada pertumbuhan jaringan—bukan jaminan hasil pasti.\n5. Penutup & CTA (30 detik): Arahkan audiens mendaftar gratis via ${link} untuk mencoba eBook Starter terlebih dahulu.`,
    },
  ];
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
