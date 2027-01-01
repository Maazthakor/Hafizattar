import { useMemo, useState } from 'react';
import { Download, MessageCircle } from 'lucide-react';
import { istDay } from '../../lib/insights';
import { formatINR } from '../../lib/imageUtils';
import {
  countCustomersBySegment,
  customersToCsv,
  filterCustomers,
  summarizeCustomers,
  thankYouMessage,
  whatsAppNumberFor,
  winBackMessage,
  type CustomerSegment,
} from '../../lib/customers';
import type { OrderDTO } from '../../types/store';

const SEGMENTS: Array<{ id: CustomerSegment; label: string }> = [
  { id: 'all', label: 'Everyone' },
  { id: 'vip', label: 'VIP' },
  { id: 'repeat', label: 'Repeat buyers' },
  { id: 'new', label: 'Ordered once' },
  { id: 'lapsed', label: 'No order for 90+ days' },
];

/** The list stays quick to scroll; the CSV download always has every customer in the current filter. */
const SHOWN_LIMIT = 150;

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function whatsAppHref(phone: string, message: string): string {
  return `https://wa.me/${whatsAppNumberFor(phone)}?text=${encodeURIComponent(message)}`;
}

export function CustomersPanel({ orders, shopName }: { orders: OrderDTO[]; shopName: string }) {
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<CustomerSegment>('all');

  const customers = useMemo(() => summarizeCustomers(orders, new Date()), [orders]);
  const counts = useMemo(() => countCustomersBySegment(customers), [customers]);
  const visible = useMemo(() => filterCustomers(customers, query, segment), [customers, query, segment]);
  const shown = visible.slice(0, SHOWN_LIMIT);

  const downloadCsv = () => {
    // The byte-order mark lets Excel read Hindi and Gujarati names correctly.
    const blob = new Blob(['\uFEFF', customersToCsv(visible)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `al-hafiz-customers-${istDay(new Date().toISOString())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#141715]">Customers ({customers.length})</h1>
          <p className="text-xs text-[#141715]/65 mt-1 max-w-2xl">
            Built from your orders. Cancelled orders are not counted. The messages are drafts: they open in
            WhatsApp, and you press send yourself.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadCsv}
          disabled={visible.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Download list (CSV)</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Customer segments">
        {SEGMENTS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={segment === item.id}
            onClick={() => setSegment(item.id)}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
              segment === item.id
                ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]/50'
            }`}
          >
            {item.label} ({counts[item.id]})
          </button>
        ))}
      </div>

      <input
        type="search"
        aria-label="Search customers"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name, city or phone number"
        className="w-full max-w-md px-3 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:ring-2 focus:ring-[#0B3B2B]/40"
      />

      {customers.length === 0 ? (
        <p className="text-sm text-[#141715]/65 text-center py-10">
          No customers yet. Someone appears here after an order that is not cancelled.
        </p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-[#141715]/65 text-center py-10">No customers match these filters.</p>
      ) : (
        <>
          <p className="text-xs text-[#141715]/65">
            Showing {shown.length} of {visible.length} customers
            {visible.length > SHOWN_LIMIT ? ' (download the CSV for the full list)' : ''}.
          </p>
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl divide-y divide-[#141715]/10">
            {shown.map((customer) => (
              <div key={customer.key} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-[#141715]">{customer.name || 'Guest shopper'}</span>
                    {customer.isVip && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-[#D4AF63]/25 text-[#8E6923]">
                        VIP
                      </span>
                    )}
                    {customer.isRepeat && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-[#0B3B2B]/10 text-[#0B3B2B]">
                        Repeat
                      </span>
                    )}
                    {customer.isLapsed && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-[#991B1B]/10 text-[#991B1B]">
                        Lapsed
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#141715]/65 mt-0.5">
                    {customer.phone}
                    {customer.city ? ` · ${customer.city}` : ''}
                  </div>
                  <div className="text-xs text-[#141715]/65 tabular-nums mt-0.5">
                    {customer.orderCount} {customer.orderCount === 1 ? 'order' : 'orders'} · {formatINR(customer.totalSpent)} spent
                    {' · '}last order {formatDay(customer.lastOrderAt)} ({customer.daysSinceLastOrder} days ago)
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={whatsAppHref(customer.phone, thankYouMessage(customer.name, shopName))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#141715]/15 text-xs font-semibold text-[#0B3B2B] hover:bg-[#0B3B2B] hover:text-[#F9F6F0] transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Thank-you draft</span>
                  </a>
                  {customer.isLapsed && (
                    <a
                      href={whatsAppHref(customer.phone, winBackMessage(customer.name, shopName))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#141715]/15 text-xs font-semibold text-[#8E6923] hover:bg-[#8E6923] hover:text-[#F9F6F0] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Win-back draft</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
