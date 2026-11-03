const questions = [
  {
    question: 'Bagaimana cara membeli?',
    answer: 'Pilih produk dan nominal, isi data tujuan, pilih metode pembayaran, lalu buat pesanan. Kamu perlu masuk ke akun untuk membeli.',
  },
  {
    question: 'Metode pembayaran apa saja yang tersedia?',
    answer: 'QRIS dan Saldo SYNCORA. QRIS bisa dibayar dengan aplikasi e-wallet atau mobile banking yang mendukung QRIS.',
  },
  {
    question: 'Berapa lama QRIS berlaku?',
    answer: 'Batas waktunya tertulis di halaman pembayaran. Kalau sudah lewat dan belum dibayar, buat QRIS baru dari halaman pesanan.',
  },
  {
    question: 'Bagaimana kalau pesanan gagal?',
    answer: 'Kalau pengiriman dinyatakan gagal, dana dikembalikan ke Saldo SYNCORA, dan bisa dipakai untuk pembelian berikutnya.',
  },
  {
    question: 'Apa arti status Diproses admin?',
    answer: 'Pesananmu sudah dibayar dan sedang dikerjakan secara manual oleh admin. Statusnya akan berubah setelah selesai.',
  },
];

export function FaqPage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Bantuan</h1>
      <div className="mt-6 divide-y divide-line border-y border-line">
        {questions.map((item) => (
          <details key={item.question} className="py-4">
            <summary className="cursor-pointer font-medium">{item.question}</summary>
            <p className="mt-2 max-w-prose text-muted">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
