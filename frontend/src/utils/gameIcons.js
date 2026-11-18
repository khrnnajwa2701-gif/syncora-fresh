// Gambar ikon game ada di frontend/public/ikon. Kategori tanpa gambar memakai huruf pertama.
const gameIcons = [
  { match: 'mobile legends', src: '/ikon/game-1.png' },
  { match: 'genshin', src: '/ikon/game-2.png' },
  { match: 'free fire', src: '/ikon/game-3.png' },
  { match: 'pubg', src: '/ikon/game-4.png' },
  { match: 'call of duty', src: '/ikon/game-5.png' },
];

export const iconFor = (name) => gameIcons.find((item) => name.toLowerCase().includes(item.match))?.src;
