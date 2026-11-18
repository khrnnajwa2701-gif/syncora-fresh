// Hiasan halaman: gelombang latar, bintang kilau, dan ikon melayang.
// Semua gambar dibuat dengan SVG sendiri. Tidak memakai logo merek apa pun.

export function Sparkle({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 0 14.6 9.4 24 12 14.6 14.6 12 24 9.4 14.6 0 12 9.4 9.4Z" />
    </svg>
  );
}

export function WaveBackdrop() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
    >
      <defs>
        <linearGradient id="wave-dark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b7bff" />
          <stop offset="1" stopColor="#1740c9" />
        </linearGradient>
        <linearGradient id="wave-soft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fb4ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#5b8cff" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <path d="M1600 0V330C1500 250 1380 250 1300 170 1240 110 1220 40 1250 0Z" fill="url(#wave-dark)" />
      <path d="M1600 0V210C1540 170 1480 120 1470 0Z" fill="#1740c9" opacity="0.55" />
      <path d="M1600 560C1500 540 1400 620 1380 720 1360 820 1450 880 1600 900Z" fill="url(#wave-dark)" />
      <path d="M1600 480C1470 470 1330 560 1300 700 1280 800 1340 870 1420 900H1600Z" fill="url(#wave-soft)" />
      <path d="M0 520C140 500 280 580 330 700 370 790 330 860 260 900H0Z" fill="url(#wave-dark)" />
      <path d="M0 640C90 640 190 700 210 790 220 840 200 880 170 900H0Z" fill="#1740c9" opacity="0.6" />
      <path d="M0 0H180C130 70 60 100 0 90Z" fill="url(#wave-dark)" opacity="0.7" />
      <path d="M-20 420C160 380 330 480 520 440 760 390 900 520 1160 470 1340 435 1480 470 1620 430V560C1460 600 1330 560 1160 600 900 660 760 540 520 590 330 630 160 540 -20 580Z" fill="url(#wave-soft)" opacity="0.5" />
    </svg>
  );
}

const glyphs = {
  gem: <path d="M6 3h12l4 6-10 12L2 9Z" />,
  bolt: <path d="M13 2 4 14h6l-1 8 9-12h-6Z" />,
  shield: <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5Z" />,
  heart: <path d="M12 21C5 15.5 2 12 2 8.5A5 5 0 0 1 12 6a5 5 0 0 1 10 2.5C22 12 19 15.5 12 21Z" />,
  star: <path d="M12 1.5 14.9 8.6 22.5 9.3 16.7 14.3 18.5 21.7 12 17.8 5.5 21.7 7.3 14.3 1.5 9.3 9.1 8.6Z" />,
  coin: <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4 1.6 3.4 3.7.5-2.7 2.6.7 3.7L12 14.4l-3.3 1.8.7-3.7-2.7-2.6 3.7-.5Z" />,
};

export function GlyphTile({ name, className = '', style, image }) {
  return (
    <span
      style={style}
      className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#2f6bff] to-[#0f2f9e] text-white shadow-[0_14px_30px_-10px_rgba(15,47,158,0.7)] ring-2 ring-white/70 ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
        {glyphs[name]}
      </svg>
      {image && (
        <img
          src={image}
          alt=""
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  );
}

// Posisi ikon relatif terhadap kotak pembungkusnya. Slot 1-5 membaca gambar dari
// frontend/public/ikon/game-1.png sampai game-5.png. Kalau filenya tidak ada, ikon generik dipakai.
const floaters = [
  { name: 'gem', image: '/ikon/game-1.png', pos: 'left-[12%] top-[0%]', rotate: '-8deg', delay: '0s', size: 'h-20 w-20' },
  { name: 'shield', image: '/ikon/game-2.png', pos: 'left-[48%] top-[6%]', rotate: '10deg', delay: '0.5s', size: 'h-[72px] w-[72px]' },
  { name: 'star', image: '/ikon/game-3.png', pos: 'left-[32%] top-[28%]', rotate: '-6deg', delay: '1s', size: 'h-[72px] w-[72px]' },
  { name: 'bolt', image: '/ikon/game-4.png', pos: 'left-[60%] top-[42%]', rotate: '12deg', delay: '1.5s', size: 'h-[68px] w-[68px]' },
  { name: 'coin', image: '/ikon/game-5.png', pos: 'left-[38%] top-[58%]', rotate: '-10deg', delay: '2s', size: 'h-16 w-16' },
];

export function FloatingIcons({ className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute ${className}`}>
      {floaters.map((item) => (
        <div key={item.name} className={`absolute ${item.pos}`} style={{ transform: `rotate(${item.rotate})` }}>
          <GlyphTile
            name={item.name}
            image={item.image}
            className={`float-slow ${item.size}`}
            style={{ animationDelay: item.delay }}
          />
        </div>
      ))}
      <span className="absolute left-[8%] top-[26%] flex h-12 w-14 items-center justify-center rounded-2xl rounded-bl-sm bg-white/90 text-[#2f6bff] shadow-lg float-slow" style={{ animationDelay: '0.9s' }}>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">{glyphs.heart}</svg>
      </span>
      <Sparkle className="absolute left-[2%] top-[18%] h-6 w-6 text-white" />
      <Sparkle className="absolute left-[68%] top-[40%] h-8 w-8 text-[#2f6bff]" />
      <Sparkle className="absolute left-[40%] top-[90%] h-5 w-5 text-white" />
    </div>
  );
}

// Pudar lembut di tepi bawah supaya bagian atas halaman menyatu dengan isi di bawahnya.
export function BottomWave() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -bottom-px z-20 h-14 bg-gradient-to-b from-transparent to-bg sm:h-20"
    />
  );
}

// Dipakai pada gambar maskot supaya bagian bawahnya memudar halus, bukan terpotong tegas.
export const fadeBottom = {
  WebkitMaskImage: 'linear-gradient(to bottom, #000 72%, transparent 100%)',
  maskImage: 'linear-gradient(to bottom, #000 72%, transparent 100%)',
};
