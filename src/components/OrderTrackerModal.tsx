import { useRef, useState } from 'react';
import { PackageSearch, Printer, X } from 'lucide-react';
import { formatINR } from '../lib/imageUtils';
import { useFocusTrap } from '../lib/useFocusTrap';
import type { OrderDTO } from '../types/store';

interface OrderTrackerModalProps {
  onClose: () => void;
}

export function OrderTrackerModal({ onClose }: OrderTrackerModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);

  const [orderCode, setOrderCode] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<OrderDTO | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      // The phone number goes in the request body, not the URL, so it stays out of access logs.
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: orderCode.trim(), phone: phone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Order not found.');
      }
      setOrder(data.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-tracker-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <PackageSearch className="w-5 h-5 text-[#0B3B2B]" />
            <h2 id="order-tracker-title" className="font-display text-2xl font-semibold text-[#141715]">
              Track Your Order
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#141715]/70 hover:bg-[#141715]/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleLookup} className="space-y-3">
            <div>
              <label htmlFor="track-order-code" className="block text-xs font-semibold text-[#141715]/70 mb-1">
                Order ID (e.g. AHP-123ABC)
              </label>
              <input
                id="track-order-code"
                type="text"
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                placeholder="AHP-123ABC"
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="track-phone" className="block text-xs font-semibold text-[#141715]/70 mb-1">
                10-Digit Mobile Number
              </label>
              <input
                id="track-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full"
            >
              {loading ? 'Checking...' : 'Check Order Status'}
            </button>
          </form>

          {error && (
            <p className="text-xs text-[#991B1B] bg-[#FEE2E2] px-3.5 py-2.5 rounded-lg">
              {error}
            </p>
          )}

          {order && (
            <div className="bg-[#FFFFFF] border border-[#141715]/12 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#141715]/10 pb-3">
                <div>
                  <div className="font-mono text-xs text-[#141715]/55">{order.orderCode}</div>
                  <div className="font-display text-xl font-semibold text-[#141715]">
                    Status: {order.orderStatus}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#141715]/15 rounded-lg hover:bg-[#F9F6F0] cursor-pointer no-print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>

              <div className="text-xs text-[#141715]/75 space-y-1">
                <div>
                  <span className="font-semibold text-[#141715]">{order.customerName}</span> ·{' '}
                  {order.customerPhone}
                </div>
                <div>
                  {order.deliveryAddress}
                </div>
                <div>
                  Payment: {order.paymentMethod} ({order.paymentStatus})
                </div>
                {order.trackingNumber && (
                  <div>
                    Courier: {order.courierName || 'Not stated'} · Tracking number:{' '}
                    <span className="font-mono">{order.trackingNumber}</span>
                  </div>
                )}
              </div>

              <div className="border-t border-[#141715]/10 pt-3 space-y-1.5 text-xs tabular-nums">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between">
                    <span>
                      {item.productName} ({item.sizeLabel}) × {item.quantity}
                    </span>
                    <span className="font-medium">{formatINR(item.lineTotal)}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t border-[#141715]/10 font-bold text-sm text-[#141715]">
                  <span>Total</span>
                  <span>{formatINR(order.totalAmount)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
