import { Link } from 'react-router-dom';
import { WhatsAppButton } from '../../components/WhatsAppButton.jsx';
import { useAuth } from '../../hooks/useAuth.js';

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
  const { user } = useAuth();

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Pusat bantuan</h1>
      <p className="mt-3 max-w-prose text-muted">
        Cari jawabannya di bawah. Kalau belum terjawab, kirim tiket bantuan, dan tim SYNCORA akan membalas di halaman tiketmu.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/bantuan/tiket/baru" className="rounded bg-accent px-5 py-3 font-bold text-on-accent">
          Buat tiket bantuan
        </Link>
        {user && (
          <Link to="/bantuan/tiket" className="rounded border border-line px-5 py-3 font-medium hover:border-accent">
            Tiket saya
          </Link>
        )}
        <WhatsAppButton />
      </div>
      <h2 className="mt-10 font-display text-2xl font-bold">Pertanyaan umum</h2>
      <div className="mt-4 divide-y divide-line border-y border-line">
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
