import { useEffect, useMemo, useState } from 'react';
import { ThemeContext } from './themeContext.js';

// Kunci baru: pengunjung lama (yang tersimpan gelap) ikut melihat tampilan terang yang baru. Pilihan mereka tersimpan lagi setelah menekan tombol tema.
const STORAGE_KEY = 'syncora-theme-v2';

function readSavedTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readSavedTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Pilihan tema tetap berlaku selama halaman terbuka.
    }
  }, [theme]);

  const value = useMemo(
    () => ({ theme, toggleTheme: () => setTheme((current) => (current === 'dark' ? 'light' : 'dark')) }),
    [theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
