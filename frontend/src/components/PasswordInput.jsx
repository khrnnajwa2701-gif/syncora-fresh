import { useState } from 'react';

export function PasswordInput({ className = '', ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <span className="relative block">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={`${className} pr-16`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
        aria-pressed={visible}
        className="absolute bottom-0 right-0 top-1 px-3 text-sm font-medium text-accent"
      >
        {visible ? 'Tutup' : 'Lihat'}
      </button>
    </span>
  );
}