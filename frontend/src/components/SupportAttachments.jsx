import { useState } from 'react';
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_SIZE, MAX_ATTACHMENTS, attachmentUrl } from '../utils/support.js';

export function AttachmentPicker({ files, onChange, disabled = false }) {
  const [error, setError] = useState('');

  function handleSelect(event) {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    setError('');
    const next = [...files];
    for (const file of picked) {
      if (!ATTACHMENT_TYPES.includes(file.type)) {
        setError(`${file.name}: hanya JPG, PNG, atau WEBP`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_SIZE) {
        setError(`${file.name}: ukuran maksimal 2 MB`);
        continue;
      }
      if (next.length >= MAX_ATTACHMENTS) {
        setError(`Maksimal ${MAX_ATTACHMENTS} gambar`);
        break;
      }
      next.push(file);
    }
    onChange(next);
  }

  return (
    <div className="text-sm">
      <label className="font-medium">
        Gambar pendukung (tidak wajib)
        <input
          type="file"
          accept={ATTACHMENT_TYPES.join(',')}
          multiple
          onChange={handleSelect}
          disabled={disabled || files.length >= MAX_ATTACHMENTS}
          className="mt-1 block w-full text-sm text-muted file:mr-3 file:rounded file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-text"
        />
      </label>
      <p className="mt-1 text-muted">JPG, PNG, atau WEBP. Maksimal {MAX_ATTACHMENTS} gambar, masing-masing 2 MB.</p>
      {error && <p role="alert" className="mt-1 font-medium">{error}</p>}
      {files.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 rounded border border-line px-3 py-2">
              <span className="min-w-0 truncate">{file.name}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, position) => position !== index))}
                className="text-accent underline disabled:opacity-60"
              >
                Hapus
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AttachmentList({ items, admin = false }) {
  if (!items?.length) {
    return null;
  }
  return (
    <ul className="mt-3 flex flex-wrap gap-3">
      {items.map((item) => {
        const url = attachmentUrl(item.id, { admin });
        return (
          <li key={item.id}>
            <a href={url} target="_blank" rel="noopener noreferrer" title={item.originalFilename} className="block">
              <img
                src={url}
                alt={`Lampiran ${item.originalFilename}`}
                loading="lazy"
                className="h-24 w-24 rounded border border-line object-cover"
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
