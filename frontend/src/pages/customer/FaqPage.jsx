import { useState } from 'react';
import { Link } from 'react-router-dom';
import { WhatsAppButton } from '../../components/WhatsAppButton.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';

export function FaqPage() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const { loading, data, error } = useApiData('/faqs', { q: q || undefined });

  function handleSearch(event) {
    event.preventDefault();
    setQ(new FormData(event.currentTarget).get('q').trim());
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Pusat bantuan</h1>
      <p className="mt-3 max-w-prose text-muted">
        Cari jawabannya di bawah. Kalau belum terjawab, kirim tiket bantuan, dan tim SYNCORA akan membalas di halaman tiketmu.
      </p>
      <div className="mt-6 flex flex-wrap items-start gap-3">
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
      <form onSubmit={handleSearch} role="search" className="mt-4 flex gap-2">
        <label htmlFor="faq-search" className="sr-only">Cari pertanyaan</label>
        <input
          id="faq-search"
          name="q"
          type="search"
          maxLength={100}
          placeholder="Cari, misalnya: QRIS, refund, deposit"
          className="min-w-0 flex-1 rounded border border-line bg-surface px-3 py-2 text-text placeholder:text-muted"
        />
        <button type="submit" className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent">Cari</button>
      </form>
      {q && (
        <p className="mt-3 text-sm text-muted">
          Hasil untuk “{q}”. <button type="button" onClick={() => setQ('')} className="text-accent underline">Tampilkan semua</button>
        </p>
      )}
      {loading && <p className="mt-6 text-muted">Memuat pertanyaan...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.faqs.length === 0 && (
        <p className="mt-6 text-muted">Belum ada jawaban yang cocok. Coba kata lain, atau buat tiket bantuan.</p>
      )}
      {data && data.faqs.length > 0 && (
        <div className="mt-4 divide-y divide-line border-y border-line">
          {data.faqs.map((item) => (
            <details key={item.id} className="py-4">
              <summary className="cursor-pointer font-medium">{item.title}</summary>
              <p className="mt-1 text-xs text-muted">{item.category}</p>
              <p className="mt-2 max-w-prose whitespace-pre-wrap text-muted">{item.content}</p>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
