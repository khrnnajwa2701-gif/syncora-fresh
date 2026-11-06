import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AttachmentPicker } from '../../components/SupportAttachments.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';
import { uploadAttachments } from '../../utils/support.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';

export function NewSupportTicketPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: categoryData, error: categoryError } = useApiData('/support/categories');
  const { data: orderData } = useApiData('/orders', { limit: 50 });
  const [categoryId, setCategoryId] = useState('');
  const [orderNumber, setOrderNumber] = useState(searchParams.get('pesanan') ?? '');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user && user.role !== 'BUYER') {
    return (
      <section className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="font-display text-4xl font-bold">Buat tiket bantuan</h1>
        <p className="mt-4 text-muted">Tiket bantuan hanya untuk akun pembeli.</p>
      </section>
    );
  }

  const category = categoryData?.categories.find((item) => String(item.id) === categoryId);
  const orderRequired = Boolean(category?.requiresOrder);
  const orders = orderData?.orders ?? [];

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setSubmitting(true);

    let ticket;
    try {
      const { data } = await api.post('/support/tickets', {
        categoryId: Number(categoryId),
        subject: form.get('subject'),
        description: form.get('description'),
        orderNumber: orderNumber || undefined,
      });
      ticket = data.ticket;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSubmitting(false);
      return;
    }

    let uploadError = '';
    try {
      await uploadAttachments(`/support/tickets/${ticket.id}/attachments`, files);
    } catch (requestError) {
      uploadError = getErrorMessage(requestError);
    }
    navigate(`/bantuan/tiket/${ticket.id}`, { replace: true, state: { uploadError } });
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-10">
      <Link to="/bantuan" className="text-sm text-accent underline">Pusat bantuan</Link>
      <h1 className="mt-2 font-display text-4xl font-bold">Buat tiket bantuan</h1>
      <p className="mt-3 text-muted">Ceritakan kendalamu. Balasan tim SYNCORA akan muncul di halaman tiket dan di notifikasi.</p>
      {categoryError && <p role="alert" className="mt-6">{categoryError}</p>}
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <label className="text-sm font-medium">
          Kategori
          <select name="categoryId" required value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={inputClass}>
            <option value="" disabled>Pilih kategori</option>
            {categoryData?.categories.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          {orderRequired ? 'Pesanan yang bermasalah' : 'Pesanan terkait (tidak wajib)'}
          <select
            name="orderNumber"
            required={orderRequired}
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value)}
            className={inputClass}
          >
            <option value="">{orderRequired ? 'Pilih pesanan' : 'Tidak terkait pesanan'}</option>
            {orders.map((order) => (
              <option key={order.id} value={order.orderNumber}>
                {order.orderNumber} · {order.items[0]?.productSnapshot.productName ?? 'Pesanan'} · {formatRupiah(order.totalAmount)}
              </option>
            ))}
          </select>
        </label>
        {orderRequired && orderData && orders.length === 0 && (
          <p className="text-sm text-muted">Belum ada pesanan di akunmu. Pilih kategori lain kalau kendalanya bukan soal pesanan.</p>
        )}
        <label className="text-sm font-medium">
          Judul
          <input name="subject" required minLength={5} maxLength={150} className={inputClass} placeholder="Contoh: Diamond belum masuk" />
        </label>
        <label className="text-sm font-medium">
          Ceritakan kendalanya
          <textarea name="description" required minLength={10} maxLength={5000} rows={6} className={inputClass} />
        </label>
        <AttachmentPicker files={files} onChange={setFiles} disabled={submitting} />
        {error && <p role="alert" className="text-sm font-medium">{error}</p>}
        <button type="submit" disabled={submitting} className="rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {submitting ? 'Mengirim...' : 'Kirim tiket'}
        </button>
      </form>
    </section>
  );
}
