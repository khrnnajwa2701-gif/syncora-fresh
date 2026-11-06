import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AttachmentList, AttachmentPicker } from '../../components/SupportAttachments.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatDateTime } from '../../utils/orderLabels.js';
import { uploadAttachments } from '../../utils/support.js';
import { adminEventLabel, adminStatusLabels, formatDuration, priorityLabels } from '../../utils/supportAdmin.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';
const selectClass = 'mt-1 block w-full rounded border border-line bg-surface px-3 py-2 text-text';

export function AdminSupportTicketDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const can = (key) => user.permissions.includes(key);
  const { loading, data, error, reload } = useApiData(`/admin/support/tickets/${id}`);
  const { data: assigneeData } = useApiData('/admin/support/assignees');
  const [reply, setReply] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [note, setNote] = useState('');
  const [noteFiles, setNoteFiles] = useState([]);
  const [statusDraft, setStatusDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const ticket = data?.ticket;

  async function sendMessage(event, kind) {
    event.preventDefault();
    const isReply = kind === 'reply';
    setActionError('');
    setBusy(true);
    try {
      const { data: result } = await api.post(`/admin/support/tickets/${id}/${isReply ? 'messages' : 'notes'}`, {
        message: isReply ? reply : note,
      });
      try {
        await uploadAttachments(`/admin/support/tickets/${id}/attachments?messageId=${result.message.id}`, isReply ? replyFiles : noteFiles);
      } catch (requestError) {
        setActionError(`Pesan terkirim, tapi lampiran gagal diunggah: ${getErrorMessage(requestError)}`);
      }
      if (isReply) {
        setReply('');
        setReplyFiles([]);
      } else {
        setNote('');
        setNoteFiles([]);
      }
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function update(path, body) {
    setActionError('');
    setBusy(true);
    try {
      await api.patch(`/admin/support/tickets/${id}/${path}`, body);
      setStatusDraft('');
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-4xl">
      <Link to="/admin/tiket" className="text-sm text-accent underline">Semua tiket</Link>
      {loading && <p className="mt-6 text-muted">Memuat tiket...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {actionError && <p role="alert" className="mt-6 font-medium">{actionError}</p>}
      {ticket && (
        <>
          <p className="mt-4 break-all text-sm text-muted">{ticket.ticketNumber}</p>
          <h1 className="mt-1 font-display text-3xl font-bold">{ticket.subject}</h1>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-4">
            <div>
              <dt className="text-muted">Pembeli</dt>
              <dd className="break-all font-medium">{ticket.user.username}</dd>
              <dd className="break-all text-muted">{ticket.user.email}</dd>
              {ticket.user.phone && <dd className="text-muted">{ticket.user.phone}</dd>}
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
              <dd className="text-muted">
                {ticket.firstResponseAt
                  ? `Dibalas ${formatDuration(ticket.createdAt, ticket.firstResponseAt)} kemudian`
                  : 'Belum dibalas'}
              </dd>
            </div>
          </dl>

          <div className="mt-6 grid gap-4 rounded border border-line p-4 text-sm md:grid-cols-3">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                update('status', { status: statusDraft || ticket.status });
              }}
            >
              <label className="font-medium">
                Status
                <select
                  value={statusDraft || ticket.status}
                  onChange={(event) => setStatusDraft(event.target.value)}
                  disabled={!can('support.update_status') || busy}
                  className={selectClass}
                >
                  {Object.entries(adminStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              {can('support.update_status') && (
                <button
                  type="submit"
                  disabled={busy || !statusDraft || statusDraft === ticket.status}
                  className="mt-2 rounded bg-accent px-3 py-1.5 font-bold text-on-accent disabled:opacity-50"
                >
                  Simpan status
                </button>
              )}
            </form>
            <label className="font-medium">
              Prioritas
              <select
                value={ticket.priority}
                onChange={(event) => update('priority', { priority: event.target.value })}
                disabled={!can('support.update_status') || busy}
                className={selectClass}
              >
                {Object.entries(priorityLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <div>
              <label className="font-medium">
                Ditangani oleh
                <select
                  value={ticket.assignedAdmin?.id ?? ''}
                  onChange={(event) => update('assign', { adminId: event.target.value || null })}
                  disabled={!can('support.assign') || busy}
                  className={selectClass}
                >
                  <option value="">Belum ditugaskan</option>
                  {ticket.assignedAdmin && !assigneeData?.assignees.some((item) => item.id === ticket.assignedAdmin.id) && (
                    <option value={ticket.assignedAdmin.id}>{ticket.assignedAdmin.username}</option>
                  )}
                  {assigneeData?.assignees.map((item) => (
                    <option key={item.id} value={item.id}>{item.username}</option>
                  ))}
                </select>
              </label>
              {can('support.assign') && ticket.assignedAdmin?.id !== user.id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => update('assign', { adminId: user.id })}
                  className="mt-2 text-accent underline disabled:opacity-50"
                >
                  Tugaskan ke saya
                </button>
              )}
            </div>
          </div>

          <h2 className="mt-8 font-display text-xl font-bold">Percakapan</h2>
          <ol className="mt-4 flex flex-col gap-3">
            <li className="max-w-[85%] rounded border border-line bg-surface p-3">
              <p className="text-xs text-muted">{ticket.user.username} (pembeli) · {formatDateTime(ticket.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{ticket.description}</p>
              <AttachmentList items={ticket.attachments} admin />
            </li>
            {ticket.messages.map((item) => {
              const fromBuyer = item.senderRole === 'BUYER';
              let boxClass = 'ml-auto border-accent';
              if (fromBuyer) boxClass = 'border-line bg-surface';
              if (item.isInternal) boxClass = 'ml-auto border-dashed border-accent bg-surface-2';
              return (
                <li key={item.id} className={`max-w-[85%] rounded border p-3 ${boxClass}`}>
                  <p className="text-xs text-muted">
                    {item.isInternal && <span className="font-bold text-accent">Catatan internal · </span>}
                    {item.sender.username} ({fromBuyer ? 'pembeli' : item.senderRole.toLowerCase()}) · {formatDateTime(item.createdAt)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{item.message}</p>
                  <AttachmentList items={item.attachments} admin />
                </li>
              );
            })}
          </ol>

          {can('support.reply') && (
            <form onSubmit={(event) => sendMessage(event, 'reply')} className="mt-6 flex flex-col gap-3">
              <label className="text-sm font-medium">
                Balas ke pembeli
                <textarea value={reply} onChange={(event) => setReply(event.target.value)} required maxLength={5000} rows={4} className={inputClass} />
              </label>
              <AttachmentPicker files={replyFiles} onChange={setReplyFiles} disabled={busy} />
              <button type="submit" disabled={busy || ticket.status === 'CLOSED'} className="self-start rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-50">
                {ticket.status === 'CLOSED' ? 'Tiket ditutup' : 'Kirim balasan'}
              </button>
            </form>
          )}

          {can('support.internal_note') && (
            <form onSubmit={(event) => sendMessage(event, 'note')} className="mt-6 flex flex-col gap-3 rounded border border-dashed border-line p-4">
              <label className="text-sm font-medium">
                Catatan internal (tidak terlihat oleh pembeli)
                <textarea value={note} onChange={(event) => setNote(event.target.value)} required maxLength={5000} rows={3} className={inputClass} />
              </label>
              <AttachmentPicker files={noteFiles} onChange={setNoteFiles} disabled={busy} />
              <button type="submit" disabled={busy} className="self-start rounded border border-accent px-5 py-2.5 font-bold text-accent disabled:opacity-50">
                Simpan catatan
              </button>
            </form>
          )}

          <h2 className="mt-8 font-display text-xl font-bold">Riwayat penanganan</h2>
          <ul className="mt-3 flex flex-col gap-1 text-sm text-muted">
            {ticket.events.map((item) => (
              <li key={item.id}>{formatDateTime(item.createdAt)}: {adminEventLabel(item)}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
