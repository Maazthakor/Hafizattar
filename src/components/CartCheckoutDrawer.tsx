import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { formatINR } from '../lib/imageUtils';
import type { CartItem, OrderDTO, ShopSettingsDTO } from '../types/store';

interface CartCheckoutDrawerProps {
  items: CartItem[];
  settings: ShopSettingsDTO;
  razorpayConfigured: boolean;
  onClose: () => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onRemoveItem: (variantId: number) => void;
  onOrderCompleted: (order: OrderDTO) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CartCheckoutDrawer({
  items,
  settings,
  razorpayConfigured,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderCompleted,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    description: string;
  } | null>(null);
  const [couponError, setCouponError] = useState('');

  // Guest checkout form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'RAZORPAY'>(
    settings.razorpayEnabled && razorpayConfigured ? 'RAZORPAY' : 'UPI',
  );
  const [upiReference, setUpiReference] = useState('');
  const [upiCopied, setUpiCopied] = useState(false);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [confirmedQrDataUrl, setConfirmedQrDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDTO | null>(null);
  const [pendingRazorpayOrder, setPendingRazorpayOrder] = useState<OrderDTO | null>(null);
  const [pendingPaymentToken, setPendingPaymentToken] = useState<string>('');

  useEffect(() => {
    setPendingRazorpayOrder(null);
    setPendingPaymentToken('');
  }, [items, appliedCoupon, paymentMethod]);

  const subtotal = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const discountAmount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, subtotal) : 0;
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const deliveryCharge =
    items.length === 0
      ? 0
      : settings.freeDeliveryThreshold > 0 && afterDiscount >= settings.freeDeliveryThreshold
      ? 0
      : settings.standardDeliveryCharge;
  const totalAmount = afterDiscount + deliveryCharge;
  const freeShippingRemaining =
    settings.freeDeliveryThreshold > 0
      ? Math.max(0, settings.freeDeliveryThreshold - afterDiscount)
      : null;

  const hasCustomQr = Boolean(settings.upiQrImageUrl?.trim());
  const hasUpiId = Boolean(settings.upiId?.trim());
  const isUpiAvailable = hasUpiId || hasCustomQr;

  const buildUpiPayUri = (amountInr: number, note: string) => {
    const pa = settings.upiId.trim();
    if (!pa) return '';
    const params = new URLSearchParams({
      pa,
      pn: settings.shopName || 'Al-Hafiz Perfume',
      am: amountInr.toFixed(2),
      cu: 'INR',
      tn: note,
    });
    return `upi://pay?${params.toString()}`;
  };

  const checkoutUpiUri = buildUpiPayUri(totalAmount, `${settings.shopName} Order`);
  const confirmedUpiUri = confirmedOrder
    ? buildUpiPayUri(confirmedOrder.totalAmount, `Order ${confirmedOrder.orderCode}`)
    : '';

  // Generate dynamic amount-locked QR code locally (no external API)
  useEffect(() => {
    if (hasCustomQr || !checkoutUpiUri || paymentMethod !== 'UPI') {
      setUpiQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(checkoutUpiUri, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [hasCustomQr, checkoutUpiUri, paymentMethod]);

  useEffect(() => {
    if (hasCustomQr || !confirmedUpiUri || !confirmedOrder || confirmedOrder.paymentMethod !== 'UPI') {
      setConfirmedQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(confirmedUpiUri, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) setConfirmedQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setConfirmedQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [hasCustomQr, confirmedUpiUri, confirmedOrder]);

  const handleCopyUpi = () => {
    if (!hasUpiId) return;
    navigator.clipboard?.writeText(settings.upiId.trim()).catch(() => undefined);
    setUpiCopied(true);
    window.setTimeout(() => setUpiCopied(false), 1800);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Capture incomplete checkout interest for WhatsApp recovery once phone is entered
  useEffect(() => {
    if (step !== 'checkout' || items.length === 0) return;
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 10) return;
    const timer = window.setTimeout(() => {
      const itemsSummary = items
        .map((i) => `${i.productName} (${i.sizeLabel}) x${i.quantity}`)
        .join(', ');
      fetch('/api/cart/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: digits,
          itemsSummary,
          subtotal,
        }),
      }).catch(() => {
        // non-blocking recovery capture
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [step, customerPhone, customerName, items, subtotal]);

  const handleApplyCoupon = async (overrideCode?: string) => {
    const codeToUse = (overrideCode ?? couponInput).trim();
    if (!codeToUse) return;
    setCouponError('');
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeToUse, subtotal, customerPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid coupon.');
      }
      setAppliedCoupon({
        code: data.code,
        discountAmount: data.discountAmount,
        description: data.description,
      });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Coupon invalid.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setCheckoutError('');

    try {
      let createdOrder = pendingRazorpayOrder;
      let paymentToken = pendingPaymentToken;
      if (!createdOrder || !paymentToken) {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName,
            customerPhone,
            deliveryAddress,
            city,
            state: stateName,
            pincode,
            orderNotes,
            paymentMethod,
            upiReference,
            couponCode: appliedCoupon?.code ?? '',
            items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not place order.');
        }
        createdOrder = data.order as OrderDTO;
        paymentToken = String(data.paymentToken ?? '');
        if (paymentMethod === 'RAZORPAY') {
          setPendingRazorpayOrder(createdOrder);
          setPendingPaymentToken(paymentToken);
        }
      }

      if (paymentMethod === 'RAZORPAY') {
        const rzpOrderRes = await fetch('/api/payments/razorpay/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderCode: createdOrder.orderCode, paymentToken }),
        });
        const rzpOrderData = await rzpOrderRes.json();
        if (!rzpOrderRes.ok) {
          if (rzpOrderRes.status === 403 || rzpOrderRes.status === 409) {
            setPendingRazorpayOrder(null);
            setPendingPaymentToken('');
          }
          throw new Error(
            rzpOrderData.error ||
              'Online Razorpay checkout is not configured yet. Please pay via UPI Direct.',
          );
        }

        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay checkout window.');
        }

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const rzp = new window.Razorpay!({
            key: rzpOrderData.keyId,
            amount: rzpOrderData.amount,
            currency: rzpOrderData.currency,
            name: settings.shopName,
            description: `Order ${createdOrder!.orderCode}`,
            order_id: rzpOrderData.razorpayOrderId,
            prefill: {
              name: customerName,
              contact: customerPhone,
            },
            handler: async (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              if (settled) return;
              settled = true;
              try {
                const verifyRes = await fetch('/api/payments/razorpay/verify', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    orderCode: createdOrder!.orderCode,
                    paymentToken,
                    ...response,
                  }),
                });
                const verifyData = await verifyRes.json();
                if (!verifyRes.ok || !verifyData.verified) {
                  reject(new Error(verifyData.error || 'Payment verification failed.'));
                  return;
                }
                createdOrder!.paymentStatus = 'paid';
                createdOrder!.orderStatus = 'Confirmed';
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => {
                if (settled) return;
                settled = true;
                reject(new Error('Payment cancelled. You can retry payment or switch to UPI Direct.'));
              },
            },
          });

          rzp.on('payment.failed', (failResp) => {
            if (settled) return;
            settled = true;
            reject(
              new Error(
                failResp?.error?.description ||
                  'Razorpay payment failed. Please try again or use another payment method.',
              ),
            );
          });

          rzp.open();
        });
      }

      setPendingRazorpayOrder(null);
      setPendingPaymentToken('');
      setConfirmedOrder(createdOrder);
      setStep('confirmed');
      onOrderCompleted(createdOrder);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to complete order.');
    } finally {
      setSubmitting(false);
    }
  };

  const cleanWhatsappDigits = settings.whatsappNumber.replace(/\D/g, '');
  const isUpiPendingVerification =
    confirmedOrder?.paymentMethod === 'UPI' && confirmedOrder.paymentStatus !== 'paid';

  const whatsappOrderHref =
    confirmedOrder && cleanWhatsappDigits
      ? `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(
          isUpiPendingVerification
            ? `Assalamu Alaikum ${settings.shopName},\n\nI have placed *Order ${confirmedOrder.orderCode}* via *UPI* and I am attaching my *payment screenshot* for verification.\n\n• Name: ${confirmedOrder.customerName}\n• Phone: ${confirmedOrder.customerPhone}\n• Amount Paid: *${formatINR(confirmedOrder.totalAmount)}*${
                confirmedOrder.upiReference ? `\n• UTR / Ref: *${confirmedOrder.upiReference}*` : ''
              }\n• Items:\n${confirmedOrder.items
                .map((i) => `  - ${i.productName} (${i.sizeLabel}) × ${i.quantity}`)
                .join('\n')}\n• Address: ${confirmedOrder.deliveryAddress}, ${confirmedOrder.city} - ${confirmedOrder.pincode}\n\nPlease verify my payment screenshot and confirm my order. Shukran!`
            : `Assalamu Alaikum ${settings.shopName},\nI have placed Order *${confirmedOrder.orderCode}*:\n${confirmedOrder.items
                .map((i) => `• ${i.productName} (${i.sizeLabel}) × ${i.quantity} = ${formatINR(i.lineTotal)}`)
                .join('\n')}\nTotal: *${formatINR(confirmedOrder.totalAmount)}* (${confirmedOrder.paymentMethod})\nDeliver to: ${confirmedOrder.customerName}, ${confirmedOrder.deliveryAddress}, ${confirmedOrder.city} - ${confirmedOrder.pincode}`,
        )}`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B0E0D]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="drawer-enter bg-[#F9F6F0] w-full max-w-lg h-full flex flex-col shadow-2xl border-l border-[#141715]/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#0B3B2B]" />
            <h2 className="font-display text-2xl font-semibold text-[#141715]">
              {step === 'bag'
                ? 'Your Scent Bag'
                : step === 'checkout'
                ? 'One-Minute Guest Checkout'
                : 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="p-2 rounded-lg text-[#141715]/70 hover:bg-[#141715]/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="space-y-5">
              <div className="bg-[#FFFFFF] border border-[#0B3B2B]/25 rounded-2xl p-6 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-[#0B3B2B] mx-auto" />
                <div className="font-mono text-xs text-[#0B3B2B] font-semibold">
                  ORDER ID: {confirmedOrder.orderCode}
                </div>
                <h3 className="font-display text-2xl font-semibold text-[#141715]">
                  Shukran, {confirmedOrder.customerName}
                </h3>
                <p className="text-xs text-[#141715]/70">
                  Your attar parcel is queued for careful packing. No account login required.
                </p>
              </div>

              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-3 text-xs">
                <div className="flex justify-between text-[#141715]/70">
                  <span>Payment Method</span>
                  <span className="font-semibold text-[#141715]">
                    {confirmedOrder.paymentMethod} ({confirmedOrder.paymentStatus})
                  </span>
                </div>
                <div className="flex justify-between text-[#141715]/70">
                  <span>Delivery Address</span>
                  <span className="text-right max-w-[240px] text-[#141715]">
                    {confirmedOrder.deliveryAddress}, {confirmedOrder.city}, {confirmedOrder.state}{' '}
                    {confirmedOrder.pincode}
                  </span>
                </div>

                <div className="border-t border-[#141715]/10 pt-3 space-y-1.5 tabular-nums">
                  {confirmedOrder.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        {item.productName} ({item.sizeLabel}) × {item.quantity}
                      </span>
                      <span className="font-medium">{formatINR(item.lineTotal)}</span>
                    </div>
                  ))}
                  {confirmedOrder.discountAmount > 0 && (
                    <div className="flex justify-between text-[#0B3B2B]">
                      <span>Coupon ({confirmedOrder.couponCode})</span>
                      <span>−{formatINR(confirmedOrder.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#141715]/70">
                    <span>Delivery</span>
                    <span>
                      {confirmedOrder.deliveryCharge === 0
                        ? 'Complimentary'
                        : formatINR(confirmedOrder.deliveryCharge)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#141715]/10 text-base font-bold text-[#141715]">
                    <span>Total Amount</span>
                    <span>{formatINR(confirmedOrder.totalAmount)}</span>
                  </div>
                </div>
              </div>

              {/* WhatsApp Payment Screenshot Verification Box for UPI Direct */}
              {isUpiPendingVerification && (
                <div className="bg-[#FEF3C7]/60 border border-[#F59E0B]/40 rounded-2xl p-5 space-y-3.5">
                  <div className="text-xs font-bold text-[#92400E] uppercase tracking-wide">
                    Step 2 · Verify Payment on WhatsApp
                  </div>
                  <p className="text-xs text-[#78350F] leading-relaxed">
                    If you haven’t paid yet, scan the QR code below for{' '}
                    <strong className="tabular-nums">{formatINR(confirmedOrder.totalAmount)}</strong>. Then send your{' '}
                    <strong>payment screenshot</strong> on WhatsApp so our team can verify and confirm your order immediately.
                  </p>

                  {(hasCustomQr || confirmedQrDataUrl) && (
                    <div className="flex flex-col items-center gap-2 bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-3">
                      <img
                        src={hasCustomQr ? settings.upiQrImageUrl : confirmedQrDataUrl}
                        alt={`UPI QR code to pay ${formatINR(confirmedOrder.totalAmount)}`}
                        className="w-40 h-40 object-contain rounded-lg"
                      />
                      {hasUpiId && (
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#0B3B2B] hover:underline cursor-pointer"
                        >
                          {upiCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{upiCopied ? 'Copied UPI ID' : settings.upiId}</span>
                        </button>
                      )}
                      {confirmedUpiUri && (
                        <a
                          href={confirmedUpiUri}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#0B3B2B]/10 text-[#0B3B2B] hover:bg-[#0B3B2B]/20"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open UPI App (GPay / PhonePe / Paytm)</span>
                        </a>
                      )}
                    </div>
                  )}

                  {whatsappOrderHref ? (
                    <a
                      href={whatsappOrderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3 px-4 inline-flex items-center justify-center gap-2 text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-xl shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send Payment Screenshot on WhatsApp</span>
                    </a>
                  ) : (
                    <p className="text-[11px] text-[#92400E] bg-white/70 rounded-lg px-3 py-2">
                      Please save Order ID <strong>{confirmedOrder.orderCode}</strong> and share your payment screenshot with our store contact once WhatsApp is configured.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 no-print">
                {whatsappOrderHref && !isUpiPendingVerification && (
                  <a
                    href={whatsappOrderHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 px-4 inline-flex items-center justify-center gap-2 text-center text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Confirm & Track on WhatsApp</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 py-3 px-4 text-xs font-semibold bg-[#FFFFFF] border border-[#141715]/15 text-[#141715] rounded-xl hover:bg-[#F1ECE1] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <ShoppingBag className="w-10 h-10 text-[#141715]/25 mx-auto" />
              <p className="font-display text-2xl font-semibold text-[#141715]">
                Your bag is awaiting its first oil
              </p>
              <p className="text-xs text-[#141715]/60 max-w-xs mx-auto">
                Explore aged Cambodian ouds, clean white musks, or curated gift coffrets.
              </p>
            </div>
          ) : step === 'bag' ? (
            <>
              {/* Free Delivery Progress (only shown when threshold > 0) */}
              {freeShippingRemaining !== null && (
                <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-3.5 text-xs">
                  {freeShippingRemaining === 0 ? (
                    <p className="text-[#0B3B2B] font-semibold">
                      Complimentary shipping unlocked on this order.
                    </p>
                  ) : (
                    <p className="text-[#141715]/75">
                      Add <span className="font-semibold text-[#141715] tabular-nums">{formatINR(freeShippingRemaining)}</span> more for complimentary shipping.
                    </p>
                  )}
                </div>
              )}

              {/* Cart Items */}
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.variantId}
                    className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-3.5 flex gap-3.5 items-center"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover bg-[#F1ECE1] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-display text-lg font-semibold text-[#141715] truncate">
                        {item.productName}
                      </h4>
                      <div className="text-xs text-[#141715]/60 tabular-nums">
                        {item.sizeLabel} · {formatINR(item.unitPrice)}
                      </div>
                      <div className="flex items-center gap-3 mt-2">
                        <div className="inline-flex items-center border border-[#141715]/15 rounded-lg bg-[#F9F6F0]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.variantId, item.quantity - 1)}
                            className="p-1.5 hover:bg-[#141715]/5 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(
                                item.variantId,
                                Math.min(item.maxStock, item.quantity + 1),
                              )
                            }
                            className="p-1.5 hover:bg-[#141715]/5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.variantId)}
                          aria-label={`Remove ${item.productName}`}
                          className="text-[#141715]/45 hover:text-[#991B1B] p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="text-sm font-bold text-[#141715] tabular-nums shrink-0">
                      {formatINR(item.unitPrice * item.quantity)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupon Box */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#141715]/70">
                    Have a coupon code?
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCouponInput('HAFIZ10');
                      void handleApplyCoupon('HAFIZ10');
                    }}
                    className="text-[11px] font-semibold text-[#0B3B2B] hover:underline cursor-pointer"
                  >
                    Tap to try HAFIZ10
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="HAFIZ10"
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] font-mono uppercase focus:outline-none focus:border-[#0B3B2B]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleApplyCoupon()}
                    className="px-4 py-2 text-xs font-semibold bg-[#141715] text-[#F9F6F0] rounded-lg hover:bg-[#0B3B2B] cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {appliedCoupon && (
                  <div className="flex items-center justify-between text-xs text-[#0B3B2B] font-medium">
                    <span>
                      Applied {appliedCoupon.code}: −{formatINR(appliedCoupon.discountAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      className="underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {couponError && <p className="text-xs text-[#991B1B]">{couponError}</p>}
              </div>
            </>
          ) : (
            /* Express Guest Checkout Form */
            <form id="guest-checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#0B3B2B] font-medium">
                  No account signup needed — order in under 1 minute
                </span>
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="text-xs font-semibold underline text-[#141715]/70 hover:text-[#141715] cursor-pointer"
                >
                  Edit Bag
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Tariq Mansoor"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="98250 12345"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                  Delivery Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House/Flat No, Street, Landmark"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Surat"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                    State *
                  </label>
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Gujarat"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                    Pincode *
                  </label>
                  <input
                    type="text"
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="395003"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141715]/75 mb-1">
                  Order Notes (Optional)
                </label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Gift wrapping message or delivery timing"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                />
              </div>

              {/* Payment Method */}
              <div className="space-y-2 pt-2">
                <label className="block text-xs font-semibold text-[#141715]/75">
                  Payment Method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {settings.razorpayEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('RAZORPAY')}
                      className={`p-3 text-left rounded-xl border text-xs cursor-pointer ${
                        paymentMethod === 'RAZORPAY'
                          ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                          : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15'
                      }`}
                    >
                      <div className="font-semibold">Razorpay Online</div>
                      <div className="opacity-75 mt-0.5">
                        {razorpayConfigured ? 'Cards / UPI / Netbanking' : 'Requires Keys'}
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('UPI')}
                    className={`p-3 text-left rounded-xl border text-xs cursor-pointer ${
                      paymentMethod === 'UPI'
                        ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                        : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15'
                    }`}
                  >
                    <div className="font-semibold">UPI Direct</div>
                    <div className="opacity-75 mt-0.5">GPay / PhonePe</div>
                  </button>
                </div>

                {paymentMethod === 'UPI' && (
                  isUpiAvailable ? (
                    <div className="bg-[#FFFFFF] border border-[#0B3B2B]/20 rounded-xl p-4 text-xs space-y-3">
                      <div className="flex flex-col items-center gap-2 text-center">
                        <div className="text-[11px] font-semibold text-[#0B3B2B] uppercase tracking-wide">
                          Scan & Pay via Any UPI App
                        </div>
                        {(hasCustomQr || upiQrDataUrl) && (
                          <img
                            src={hasCustomQr ? settings.upiQrImageUrl : upiQrDataUrl}
                            alt={`UPI QR code for ${settings.shopName}`}
                            className="w-44 h-44 object-contain rounded-xl border border-[#141715]/10 bg-white p-1.5"
                          />
                        )}
                        <div>
                          Pay exact amount:{' '}
                          <strong className="text-sm text-[#0B3B2B] tabular-nums">
                            {formatINR(totalAmount)}
                          </strong>
                        </div>
                        {hasUpiId && (
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F9F6F0] border border-[#141715]/12 font-mono text-[11px] font-semibold text-[#0B3B2B] hover:border-[#0B3B2B]/40 cursor-pointer"
                          >
                            {upiCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{upiCopied ? 'Copied!' : settings.upiId}</span>
                          </button>
                        )}
                        {checkoutUpiUri && (
                          <a
                            href={checkoutUpiUri}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#0B3B2B] text-[#F9F6F0] hover:bg-[#092A20]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Pay in GPay / PhonePe / Paytm</span>
                          </a>
                        )}
                      </div>

                      <input
                        type="text"
                        value={upiReference}
                        onChange={(e) => setUpiReference(e.target.value)}
                        placeholder="Optional UPI Transaction / UTR Number"
                        className="w-full px-3 py-2 rounded-lg border border-[#141715]/15 bg-[#F9F6F0] font-mono text-xs"
                      />

                      <ol className="text-[11px] text-[#141715]/70 space-y-1 list-decimal list-inside bg-[#F9F6F0] rounded-lg px-3 py-2">
                        <li>Scan QR or open your UPI app and pay {formatINR(totalAmount)}.</li>
                        <li>Take a screenshot of the successful payment screen.</li>
                        <li>Place order below and send the screenshot on WhatsApp to get verified.</li>
                      </ol>
                    </div>
                  ) : (
                    <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-3 py-2 rounded-lg">
                      UPI Direct is not available yet because the store UPI ID / QR code has not been set in Store Settings. Please select Razorpay Online.
                    </p>
                  )
                )}

                {paymentMethod === 'RAZORPAY' && !razorpayConfigured && (
                  <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-3 py-2 rounded-lg">
                    Razorpay API keys are not configured in server secrets yet. Select UPI Direct for immediate ordering.
                  </p>
                )}
              </div>

              {checkoutError && (
                <p className="text-xs text-[#991B1B] bg-[#FEE2E2] px-3.5 py-2.5 rounded-lg">
                  {checkoutError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer Totals & CTA */}
        {items.length > 0 && step !== 'confirmed' && (
          <div className="px-6 py-4 bg-[#FFFFFF] border-t border-[#141715]/10 space-y-3 shrink-0">
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-[#141715]/70">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#0B3B2B] font-medium">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span>−{formatINR(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#141715]/70">
                <span>Delivery</span>
                <span>{deliveryCharge === 0 ? 'Complimentary' : formatINR(deliveryCharge)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#141715] pt-1.5 border-t border-[#141715]/10">
                <span>Total</span>
                <span>{formatINR(totalAmount)}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 text-sm font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] transition-colors cursor-pointer"
              >
                Proceed to Guest Checkout →
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  type="submit"
                  form="guest-checkout-form"
                  disabled={submitting || (paymentMethod === 'UPI' && !isUpiAvailable)}
                  className="w-full py-3 text-sm font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] disabled:opacity-50 transition-colors cursor-pointer tabular-nums"
                >
                  {submitting
                    ? 'Verifying & Processing...'
                    : paymentMethod === 'RAZORPAY'
                    ? `Pay Online with Razorpay · ${formatINR(totalAmount)}`
                    : `Place Order & Verify on WhatsApp · ${formatINR(totalAmount)}`}
                </button>
                <p className="text-[11px] text-center text-[#141715]/55">
                  Server-locked pricing, signed checkout session, and verified Razorpay signature check.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
