import { useEffect, useState } from 'react';
import { authFetch } from '../../lib/session';

/** A "tell me when it is back" request from a shopper. */
interface StockAlertDTO {
  id: number;
  productName: string;
  sizeLabel: string;
  inStockNow: boolean;
  customerName: string;
  customerPhone: string;
  status: 'waiting' | 'notified' | 'dismissed';
  requestedAt: string;
  notifiedAt: string | null;
}

/** A wholesale, gifting or general enquiry from the website. */
interface EnquiryDTO {
  id: number;
  kind: 'wholesale' | 'gifting' | 'general';
  name: string;
  phone: string;
  city: string;
  message: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
}

const KIND_LABELS: Record<EnquiryDTO['kind'], string> = {
  wholesale: 'Wholesale',
  gifting: 'Gifting',
  general: 'General',
};

/**
 * A WhatsApp link that opens a chat with a message ready to edit and send. The shop sends each message
 * itself; nothing is sent automatically.
 */
function whatsappLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`;
}

function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RequestsPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const [alerts, setAlerts] = useState<StockAlertDTO[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [alertsRes, enquiriesRes] = await Promise.all([
        authFetch('/api/admin/stock-alerts'),
        authFetch('/api/admin/enquiries'),
      ]);
      const alertsData = await alertsRes.json().catch(() => ({}));
      const enquiriesData = await enquiriesRes.json().catch(() => ({}));
      if (!alertsRes.ok || !enquiriesRes.ok) {
        setError(alertsData.error || enquiriesData.error || 'Could not load customer requests.');
        return;
      }
      setAlerts(Array.isArray(alertsData.alerts) ? (alertsData.alerts as StockAlertDTO[]) : []);
      setEnquiries(Array.isArray(enquiriesData.enquiries) ? (enquiriesData.enquiries as EnquiryDTO[]) : []);
      setError('');
    } catch {
      setError('Could not load customer requests. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const setAlertStatus = async (alert: StockAlertDTO, status: StockAlertDTO['status']) => {
    const res = await authFetch(`/api/admin/stock-alerts/${alert.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      onNotify(data.error || 'Could not update this request.');
      return;
    }
    await loadAll();
  };

  const messageCustomer = (alert: StockAlertDTO) => {
    const name = alert.customerName ? ` ${alert.customerName}` : '';
    const text = `Assalamu Alaikum${name}, the ${alert.sizeLabel} of ${alert.productName} is back in stock at Al-Hafiz Perfume. Reply here if you would like to order.`;
    // Open the chat first, so the browser does not block it, then record that the customer was told.
    window.open(whatsappLink(alert.customerPhone, text), '_blank', 'noopener,noreferrer');
    void setAlertStatus(alert, 'notified');
  };

  const setEnquiryStatus = async (enquiry: EnquiryDTO, status: EnquiryDTO['status']) => {
    const res = await authFetch(`/api/admin/enquiries/${enquiry.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      onNotify(data.error || 'Could not update this enquiry.');
      return;
    }
    await loadAll();
  };

  const replyToEnquiry = (enquiry: EnquiryDTO) => {
    const name = enquiry.name ? ` ${enquiry.name}` : '';
    const text = `Assalamu Alaikum${name}, thank you for contacting Al-Hafiz Perfume about ${KIND_LABELS[enquiry.kind].toLowerCase()} orders. We have your message and will reply shortly.`;
    window.open(whatsappLink(enquiry.phone, text), '_blank', 'noopener,noreferrer');
    if (enquiry.status === 'new') void setEnquiryStatus(enquiry, 'contacted');
  };

  const openAlerts = alerts.filter((alert) => alert.status !== 'dismissed');
  const readyToSend = openAlerts.filter((alert) => alert.status === 'waiting' && alert.inStockNow);
  const openEnquiries = enquiries.filter((enquiry) => enquiry.status !== 'closed');

  if (loading) {
    return <p className="text-xs text-[#141715]/60">Loading customer requests…</p>;
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#141715]">Customer Requests</h1>
        <p className="text-xs text-[#141715]/65 mt-1">
          Back-in-stock sign-ups and wholesale or gifting enquiries from the website. Each message opens in WhatsApp for
          you to send; nothing is sent automatically.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-3">
          <p className="text-xs text-[#991B1B]">{error}</p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="text-xs font-semibold underline underline-offset-2 text-[#0B3B2B]"
          >
            Try again
          </button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[#141715]">Back in stock: tell these customers</h2>
          <span className="text-xs text-[#141715]/60">
            {readyToSend.length} ready to message · {openAlerts.length} open
          </span>
        </div>
        {openAlerts.length === 0 ? (
          <p className="text-xs text-[#141715]/60">
            No open requests. When a sold-out size is asked about on the website, it appears here.
          </p>
        ) : (
          openAlerts.map((alert) => (
            <article key={alert.id} className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#141715]">
                    {alert.productName} · {alert.sizeLabel}
                  </div>
                  <div className="text-xs text-[#141715]/70 mt-0.5">
                    {alert.customerName || 'Customer'} · {alert.customerPhone} · asked {shortDateTime(alert.requestedAt)}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold">
                    {alert.inStockNow ? (
                      <span className="rounded-full bg-[#0B3B2B]/10 px-2 py-0.5 text-[#0B3B2B]">Back in stock</span>
                    ) : (
                      <span className="rounded-full bg-[#141715]/10 px-2 py-0.5 text-[#141715]/70">Still sold out</span>
                    )}
                    {alert.status === 'notified' && (
                      <span className="rounded-full bg-[#141715]/10 px-2 py-0.5 text-[#141715]/70">
                        Messaged {alert.notifiedAt ? shortDateTime(alert.notifiedAt) : ''}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => messageCustomer(alert)}
                    disabled={!alert.inStockNow}
                    className="rounded-lg bg-[#0B3B2B] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Message on WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => void setAlertStatus(alert, 'dismissed')}
                    className="rounded-lg border border-[#141715]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#141715]/5"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[#141715]">Wholesale and gifting enquiries</h2>
          <span className="text-xs text-[#141715]/60">{openEnquiries.length} open</span>
        </div>
        {enquiries.length === 0 ? (
          <p className="text-xs text-[#141715]/60">No enquiries yet. They arrive from the Wholesale &amp; Gifting form on the site.</p>
        ) : (
          enquiries.map((enquiry) => (
            <article key={enquiry.id} className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#141715]">
                    {KIND_LABELS[enquiry.kind]} · {enquiry.name}
                    {enquiry.city ? `, ${enquiry.city}` : ''}
                  </div>
                  <div className="text-xs text-[#141715]/70 mt-0.5">
                    {enquiry.phone} · received {shortDateTime(enquiry.createdAt)}
                  </div>
                  <p className="text-sm text-[#141715]/85 mt-2 whitespace-pre-line">{enquiry.message}</p>
                </div>
                <div className="flex flex-col gap-2 shrink-0 items-stretch">
                  <button
                    type="button"
                    onClick={() => replyToEnquiry(enquiry)}
                    className="rounded-lg bg-[#0B3B2B] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Reply on WhatsApp
                  </button>
                  <select
                    aria-label="Enquiry status"
                    value={enquiry.status}
                    onChange={(event) => void setEnquiryStatus(enquiry, event.target.value as EnquiryDTO['status'])}
                    className="rounded-lg border border-[#141715]/20 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
