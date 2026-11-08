import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PaymentPanel } from '../../components/PaymentPanel.jsx';
import { ReviewForm } from '../../components/ReviewForm.jsx';
import { WhatsAppButton } from '../../components/WhatsAppButton.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime, fulfillmentLabels, orderStatusLabels, paymentMethodLabels, paymentStatusLabels } from '../../utils/orderLabels.js';

export function OrderDetailPage() {
  const { id } = useParams();
  const { loading, data, error, reload } = useApiData(`/orders/${id}`);
  const [actionError, setActionError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const processing = data?.order.orderStatus === 'PROCESSING' || data?.order.orderStatus === 'PAID';

  useEffect(() => {
    if (!processing) return undefined;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [processing, reload]);

  async function handleCancel() {
    if (!window.confirm('Batalkan pesanan ini?')) return;
    setActionError('');
    setCancelling(true);
    try {
      await api.post(`/orders/${id}/cancel`);
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setCancelling(false);
    }
  }

  if (loading) return <p className="mx-auto max-w-3xl px-4 py-10 text-muted">Memuat pesanan...</p>;
  if (error) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-10">
        <p role="alert">{error}</p>
        <Link to="/pesanan" className="mt-3 inline-block text-accent underline">Kembali ke pesanan saya</Link>
      </section>
    );
  }

  const { order } = data;
  const canCancel = order.orderStatus === 'PENDING' && order.paymentStatus === 'UNPAID';

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <Link to="/pesanan" className="text-sm text-accent underline">Pesanan saya</Link>
      <h1 className="mt-2 font-display text-3xl font-bold">Invoice</h1>
      <p className="mt-1 break-all text-muted">{order.orderNumber}</p>

      <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <div><dt className="text-sm text-muted">Status pesanan</dt><dd className="font-medium">{orderStatusLabels[order.orderStatus]}</dd></div>
        <div><dt className="text-sm text-muted">Status pembayaran</dt><dd className="font-medium">{paymentStatusLabels[order.paymentStatus]}</dd></div>
        <div><dt className="text-sm text-muted">Metode pembayaran</dt><dd className="font-medium">{paymentMethodLabels[order.paymentMethod]}</dd></div>
        <div><dt className="text-sm text-muted">Dibuat</dt><dd className="font-medium">{formatDateTime(order.createdAt)}</dd></div>
      </dl>

      <ul className="mt-6 divide-y divide-line border-y border-line">
        {order.items.map((item) => (
          <li key={item.id} className="flex flex-wrap justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="font-medium">{item.productSnapshot.productName}</p>
              <p className="text-sm text-muted">{item.productSnapshot.variantName}</p>
              <p className="text-sm">Pengiriman: {fulfillmentLabels[item.fulfillmentStatus]}</p>
              {item.serialNumber && <p className="break-all text-sm font-medium">Kode/SN: {item.serialNumber}</p>}
              {Object.values(item.destination).length > 0 && (
                <p className="break-all text-sm text-muted">Tujuan: {Object.values(item.destination).join(' / ')}</p>
              )}
            </div>
            <p className="font-medium">{formatRupiah(item.lineTotal)}</p>
          </li>
        ))}
      </ul>

      {Number(order.discountAmount) > 0 && (
        <p className="mt-4 flex justify-between text-sm">
          <span>Potongan voucher</span>
          <span>-{formatRupiah(order.discountAmount)}</span>
        </p>
      )}
      <p className="mt-4 flex justify-between text-lg font-bold">
        <span>Total</span>
        <span className="text-accent">{formatRupiah(order.totalAmount)}</span>
      </p>

      {order.orderStatus === 'SUCCESS' && order.items.map((item) => <ReviewForm key={item.id} item={item} />)}
      {canCancel && <PaymentPanel order={order} onPaid={reload} />}
      {actionError && <p role="alert" className="mt-4 text-sm font-medium">{actionError}</p>}
      {canCancel && (
        <button type="button" disabled={cancelling} onClick={handleCancel} className="mt-4 rounded border border-line px-4 py-2 text-sm hover:border-accent disabled:opacity-60">
          {cancelling ? 'Membatalkan...' : 'Batalkan pesanan'}
        </button>
      )}
      <div className="mt-8 rounded border border-line p-4 text-sm">
        <p className="font-medium">Ada kendala dengan pesanan ini?</p>
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <Link to={`/bantuan/tiket/baru?pesanan=${encodeURIComponent(order.orderNumber)}`} className="rounded bg-accent px-5 py-3 font-bold text-on-accent">
            Buat tiket bantuan
          </Link>
          <WhatsAppButton orderNumber={order.orderNumber} />
        </div>
      </div>
    </section>
  );
}



