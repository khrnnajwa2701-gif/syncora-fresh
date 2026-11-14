import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { accountItems } from '../utils/accountItems.js';

const itemClass = 'block px-4 py-2 text-sm text-text hover:bg-line/40';

export function AccountMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const items = accountItems(user.role);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="rounded border border-line px-3 py-1.5 text-sm font-medium text-text hover:border-accent"
      >
        {user.username} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-52 rounded border border-line bg-surface py-1 shadow-lg">
          {items.map((item) => (
            <Link key={item.to} to={item.to} role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className={`${itemClass} w-full border-t border-line text-left`}
          >
            Keluar
          </button>
        </div>
      )}
    </div>
  );
}
