import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AttachmentList, AttachmentPicker } from '../../components/SupportAttachments.jsx';
import { WhatsAppButton } from '../../components/WhatsAppButton.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatDateTime } from '../../utils/orderLabels.js';
import { supportStatusHelp, supportStatusLabels, uploadAttachments } from '../../utils/support.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';

function eventLabel(event) {
  if (event.eventType === 'CREATED') return 'Tiket dibuat';
  if (event.eventType === 'CONFIRMED') return 'Kamu mengonfirmasi masalah selesai';
  return `Status: ${supportStatusLabels[event.newValue] ?? event.newValue}`;
}

export function SupportTicketDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { loading, data, error, reload } = useApiData(`/support/tickets/${id}`);
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(
    location.state?.uploadError ? `Tiket dibuat, tapi lampiran gagal diunggah: ${location.state.uploadError}` : '',
  );
  const ticket = data?.ticket;

  async function handleReply(event) {
    event.preventDefault();
    setActionError('');
    setBusy(true);
    try {
      const { data: result } = await api.post(`/support/tickets/${id}/messages`, { message });
      try {
        await uploadAttachments(`/support/tickets/${id}/attachments?messageId=${result.message.id}`, files);
      } catch (requestError) {
        setActionError(`Pesan terkirim, tapi lampiran gagal diunggah: ${getErrorMessage(requestError)}`);
      }
      setMessage('');
      setFiles([]);
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    setActionError('');
    setBusy(true);
    try {
      await api.post(`/support/tickets/${id}/confirm`);
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <Link to="/bantuan/tiket" className="text-sm text-accent underline">Tiket saya</Link>
      {loading && <p className="mt-6 text-muted">Memuat tiket...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {actionError && <p role="alert" className="mt-6 font-medium">{actionError}</p>}
      {ticket && (
        <>
          <p className="mt-4 break-all text-sm text-muted">{ticket.ticketNumber}</p>
          <h1 className="mt-1 font-display text-3xl font-bold">{ticket.subject}</h1>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted">Status</dt>
              <dd className="font-medium">{supportStatusLabels[ticket.status]}</dd>
            </div>
            <div>
              <dt className="text-muted">Kategori</dt>
              <dd className="font-medium">{ticket.category.name}</dd>
            </div>
            <div>
              <dt className="text-muted">Pesanan</dt>
              <dd className="break-all font-medium">{ticket.order?.orderNumber ?? '-'}</dd>
            </div>
            <div>
              <dt className="text-muted">Dibuat</dt>
              <dd className="font-medium">{formatDateTime(ticket.createdAt)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-muted">{supportStatusHelp[ticket.status]}</p>
          <div className="mt-3">
            <WhatsAppButton ticketNumber={ticket.ticketNumber} orderNumber={ticket.order?.orderNumber} category={ticket.category.name} />
          </div>

          {ticket.status === 'RESOLVED' && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={busy}
              className="mt-4 rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60"
            >
              Ya, masalah sudah selesai
            </button>
          )}

          <h2 className="mt-8 font-display text-xl font-bold">Percakapan</h2>
          <ol className="mt-4 flex flex-col gap-3">
            <li className="ml-auto max-w-[85%] rounded border border-accent p-3">
              <p className="text-xs text-muted">Kamu · {formatDateTime(ticket.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{ticket.description}</p>
              <AttachmentList items={ticket.attachments} />
            </li>
            {ticket.messages.map((item) => {
              const mine = item.senderRole === 'BUYER';
              return (
                <li key={item.id} className={`max-w-[85%] rounded border p-3 ${mine ? 'ml-auto border-accent' : 'border-line bg-surface'}`}>
                  <p className="text-xs text-muted">{mine ? 'Kamu' : 'Tim SYNCORA'} · {formatDateTime(item.createdAt)}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{item.message}</p>
                  <AttachmentList items={item.attachments} />
                </li>
              );
            })}
          </ol>

          {ticket.status === 'CLOSED' ? (
            <p className="mt-6 text-sm text-muted">
              Tiket ini sudah ditutup. <Link to="/bantuan/tiket/baru" className="text-accent underline">Buat tiket baru</Link>
            </p>
          ) : (
            <form onSubmit={handleReply} className="mt-6 flex flex-col gap-4">
              <label className="text-sm font-medium">
                Balas
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  required
                  maxLength={5000}
                  rows={4}
                  className={inputClass}
                />
              </label>
              <AttachmentPicker files={files} onChange={setFiles} disabled={busy} />
              <button type="submit" disabled={busy} className="self-start rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
                {busy ? 'Mengirim...' : 'Kirim balasan'}
              </button>
            </form>
          )}

          <h2 className="mt-8 font-display text-xl font-bold">Riwayat</h2>
          <ul className="mt-3 flex flex-col gap-1 text-sm text-muted">
            {ticket.events.map((item) => (
              <li key={`${item.eventType}-${item.createdAt}`}>
                {formatDateTime(item.createdAt)}: {eventLabel(item)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
