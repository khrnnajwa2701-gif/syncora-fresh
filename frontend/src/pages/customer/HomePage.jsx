import { Link } from 'react-router-dom';
import { Sparkle, WaveBackdrop } from '../../components/Decor.jsx';
import HomeSocialProof from '../../components/HomeSocialProof.jsx';

const highlights = [
  { title: 'Proses', text: 'Instan', icon: 'M13 3 5 13.500h6L10 21l8-10.500h-6Z' },
  { title: 'Aman &', text: 'Terpercaya', icon: 'M12 3 5 6v5.500c0 4.300 3 7.800 7 9.500 4-1.700 7-5.200 7-9.500V6ZM9 12l2.200 2.200L15.500 10' },
  { title: 'Harga', text: 'Bersahabat', icon: 'M18.500 5.500 5.500 18.500M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM16 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z' },
  { title: 'Ada yang', text: 'Membantu', icon: 'M4.500 14v-2a7.500 7.500 0 0 1 15 0v2M4.500 14h3v4.500h-1.500a1.500 1.500 0 0 1-1.500-1.500ZM19.500 14h-3v4.500H18a1.500 1.500 0 0 0 1.500-1.500ZM18 18.500c0 1.600-2.500 2.500-6 2.500' },
];

export function HomePage() {
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <WaveBackdrop />
        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-28 pt-10 sm:pt-14 md:pb-48 md:pt-16 lg:pb-52">
          <p className="fade-up inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-4 py-1.5 text-sm font-bold text-accent shadow-sm backdrop-blur">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 3 5 13.500h6L10 21l8-10.500h-6Z" /></svg>
            Top Up Game &amp; Digital Product
          </p>
          <h1 style={{ animationDelay: '80ms' }} className="fade-up mt-5 max-w-2xl font-display text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">
            Top Up Lebih Mudah, Lebih Hemat di <span className="italic text-accent">Syncora!</span>
          </h1>
          <svg aria-hidden="true" viewBox="0 0 240 14" className="mt-1 hidden h-3.5 w-60 text-accent-strong sm:block"><path d="M2 10C60 2 150 2 238 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
          <p style={{ animationDelay: '160ms' }} className="fade-up mt-4 max-w-md text-lg font-medium text-muted sm:text-xl">
            Proses cepat, harga terbaik, dan transaksi aman.
          </p>
          <div style={{ animationDelay: '240ms' }} className="fade-up mt-7 flex flex-wrap gap-3">
            <Link to="/masuk" state={{ from: '/produk' }} className="rounded-2xl border border-accent/40 bg-surface px-7 py-3.5 font-bold text-accent shadow-lg shadow-accent/20 hover:border-accent hover:brightness-95">
              Mulai Top Up →
            </Link>
            <Link to="/cek-transaksi" className="rounded-2xl bg-gradient-to-r from-accent-strong/90 to-accent/90 px-7 py-3.5 font-semibold text-on-accent shadow-lg shadow-accent/30 backdrop-blur hover:brightness-110">
              Cek Transaksi
            </Link>
          </div>
        </div>
        <Sparkle className="absolute left-6 top-1/2 hidden h-6 w-6 text-accent lg:block" />
        <Sparkle className="absolute right-10 top-24 hidden h-9 w-9 text-accent lg:block" />
        <Sparkle className="absolute bottom-40 left-[44%] hidden h-5 w-5 text-accent/70 lg:block" />
        {/* Maskot Sora: frontend/public/maskot.png. Kalau tidak ada, gambar disembunyikan. */}
        <img
          src="/maskot.png"
          alt=""
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 82%, transparent 100%)', maskImage: 'linear-gradient(to bottom, #000 82%, transparent 100%)' }}
          className="float-slow pointer-events-none absolute -bottom-2 right-0 z-10 hidden h-[430px] w-auto lg:block xl:right-10 xl:h-[560px]"
        />
      </section>

      <section aria-label="Keunggulan" className="relative z-20 mx-auto -mt-16 max-w-6xl px-4 md:-mt-20">
        <ul className="card-cut grid grid-cols-2 gap-y-5 bg-surface/65 p-5 backdrop-blur-md md:grid-cols-4 md:p-6" style={{ boxShadow: '0 12px 32px -16px rgba(29, 78, 216, 0.3)' }}>
          {highlights.map((item) => (
            <li key={item.title} className="flex items-center justify-center gap-3 md:border-r md:border-line md:last:border-r-0">
              <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
              </span>
              <span className="text-sm font-bold leading-tight">{item.title}<br />{item.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <HomeSocialProof />
    </>
  );
}
