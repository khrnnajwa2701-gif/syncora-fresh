import { Link } from 'react-router-dom';
import { WhatsAppButton } from './WhatsAppButton.jsx';

export function MaintenanceNotice({ message }) {
  return (
    <section className="mx-auto max-w-2xl px-4 py-16 text-center">
      <h1 className="font-display text-4xl font-bold">Toko sedang dalam perawatan</h1>
      <p className="mt-4 whitespace-pre-wrap text-muted">
        {message || 'SYNCORA sedang dalam perawatan. Silakan kembali beberapa saat lagi.'}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <WhatsAppButton />
      </div>
      <p className="mt-8 text-sm text-muted">
        Tim SYNCORA? <Link to="/masuk" className="text-accent underline">Masuk</Link>
      </p>
    </section>
  );
}
