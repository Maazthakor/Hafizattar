import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  MessageCircle,
  Mic,
  Minus,
  Plus,
  Printer,
  ShoppingBag,
  Smartphone,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { formatINR } from '../lib/imageUtils';
import {
  calculateOrderTotals,
  GIFT_WRAP_FEE_INR,
  lookupIndianPincodeLocation,
} from '../lib/storeLogic';
import { useFocusTrap } from '../lib/useFocusTrap';
import type { CartItem, OrderDTO, ShopSettingsDTO } from '../types/store';
import { PRODUCT_PLACEHOLDER } from '../lib/placeholder';

interface CartCheckoutDrawerProps {
  items: CartItem[];
  settings: ShopSettingsDTO;
  razorpayConfigured: boolean;
  onClose: () => void;
  onUpdateQty: (variantId: number, qty: number) => void;
  onRemoveItem: (variantId: number) => void;
  onOrderCompleted: (order: OrderDTO) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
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
  const drawerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  useFocusTrap(drawerRef, true, onClose);

  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');

  // Guest checkout form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [pincodeLookupNote, setPincodeLookupNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [orderNotes, setOrderNotes] = useState('');
  const [giftWrapEnabled, setGiftWrapEnabled] = useState(false);
  const [engravingInitials, setEngravingInitials] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [dictationLang, setDictationLang] = useState<'en-IN' | 'hi-IN' | 'gu-IN'>('en-IN');
  const [isDictating, setIsDictating] = useState(false);
  const [dictationError, setDictationError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'RAZORPAY' | 'COD'>(() => {
    // Start on a method that can actually be used.
    if (settings.razorpayEnabled && razorpayConfigured) return 'RAZORPAY';
    if (settings.upiId?.trim() || settings.upiQrImageUrl?.trim()) return 'UPI';
    if (settings.codEnabled) return 'COD';
    return 'UPI';
  });
  const [upiReference, setUpiReference] = useState('');
  const [upiCopied, setUpiCopied] = useState(false);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [confirmedQrDataUrl, setConfirmedQrDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDTO | null>(null);
  const [pendingRazorpayOrder, setPendingRazorpayOrder] = useState<OrderDTO | null>(null);
  const [pendingPaymentToken, setPendingPaymentToken] = useState<string>('');

  // Discount code. The server checks it against the bag; the saving shown here is the figure it will charge.
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number; description: string } | null>(
    null,
  );
  const [couponMessage, setCouponMessage] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  // Only the newest check may change the screen, so a slow answer for an old bag cannot overwrite a newer one.
  const couponCheckSeq = useRef(0);

  useEffect(() => {
    setPendingRazorpayOrder(null);
    setPendingPaymentToken('');
  }, [items, paymentMethod, giftWrapEnabled, engravingInitials, giftMessage, orderNotes, appliedCoupon?.code]);

  const stopDictation = () => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // already stopped
      }
    }
    setIsDictating(false);
  };

  useEffect(() => {
    if (!giftWrapEnabled && isDictating) {
      stopDictation();
    }
  }, [giftWrapEnabled, isDictating]);

  useEffect(() => {
    return () => {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.abort();
        } catch {
          // ignore cleanup abort errors
        }
      }
    };
  }, []);

  const handleToggleDictation = () => {
    setDictationError('');
    if (isDictating) {
      stopDictation();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setDictationError('Voice dictation is not supported in this browser. Please type your note.');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = dictationLang;
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        let spoken = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal && result[0]?.transcript) {
            spoken += `${result[0].transcript} `;
          }
        }
        const cleaned = spoken.trim();
        if (!cleaned) return;
        setGiftMessage((prev) => {
          const next = prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned;
          return next.slice(0, 180);
        });
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setDictationError('Microphone access was blocked. Allow microphone permission to dictate.');
        } else if (event.error === 'no-speech') {
          setDictationError('No speech detected. Tap the microphone and try again.');
        } else if (event.error !== 'aborted') {
          setDictationError('Could not capture voice note. Please try again or type your message.');
        }
        stopDictation();
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsDictating(false);
      };

      recognitionRef.current = recognition;
      setIsDictating(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsDictating(false);
      setDictationError('Unable to start voice dictation right now. Please type your message.');
    }
  };

  const rawSubtotal = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const couponSaving = appliedCoupon?.discountAmount ?? 0;
  const {
    subtotal,
    discountAmount,
    deliveryCharge,
    giftWrapCharge,
    totalAmount,
  } =
    items.length === 0
      ? { subtotal: 0, discountAmount: 0, deliveryCharge: 0, giftWrapCharge: 0, totalAmount: 0 }
      : calculateOrderTotals({
          subtotal: rawSubtotal,
          discountAmount: couponSaving,
          freeDeliveryThreshold: settings.freeDeliveryThreshold,
          standardDeliveryCharge: settings.standardDeliveryCharge,
          giftWrapEnabled,
        });
  const freeShippingRemaining =
    settings.freeDeliveryThreshold > 0
      ? Math.max(0, settings.freeDeliveryThreshold - (subtotal - discountAmount))
      : null;

  const bagKey = items.map((item) => `${item.variantId}x${item.quantity}`).join(',');
  const phoneDigits = customerPhone.replace(/\D/g, '');
  const phoneKey = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : '';

  const applyCouponCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      setCouponMessage('Enter a coupon code.');
      return;
    }
    if (items.length === 0) return;
    const checkId = ++couponCheckSeq.current;
    const isLatest = () => checkId === couponCheckSeq.current;
    setCouponBusy(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          customerPhone: phoneDigits,
          items: items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!isLatest()) return;
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponMessage(data.error || 'Unable to check this coupon right now.');
        return;
      }
      if (data.valid) {
        setAppliedCoupon({ code: data.code, discountAmount: data.discountAmount, description: data.description });
        setCouponMessage(`${data.description}. You save ${formatINR(data.discountAmount)}.`);
        setCouponInput('');
      } else {
        setAppliedCoupon(null);
        setCouponMessage(data.reason || 'That coupon code is not valid.');
      }
    } catch {
      if (isLatest()) setCouponMessage('Unable to check this coupon right now. Please try again.');
    } finally {
      if (isLatest()) setCouponBusy(false);
    }
  };

  const removeCoupon = () => {
    // A check still running must not bring the code back after it was removed.
    couponCheckSeq.current += 1;
    setCouponBusy(false);
    setAppliedCoupon(null);
    setCouponMessage('');
  };

  // A code that was applied is checked again when the bag or the phone number changes, so the saving stays right.
  const appliedCode = appliedCoupon?.code ?? '';
  useEffect(() => {
    if (!appliedCode || items.length === 0) return;
    void applyCouponCode(appliedCode);
  }, [bagKey, phoneKey]);

  const hasCustomQr = Boolean(settings.upiQrImageUrl?.trim());
  const hasUpiId = Boolean(settings.upiId?.trim());
  const isUpiAvailable = hasUpiId || hasCustomQr;
  // Which payment options can be used right now. If none can, the checkout says so and cannot place an order.
  const isRazorpayAvailable = Boolean(settings.razorpayEnabled && razorpayConfigured);
  const isCodAvailable = Boolean(settings.codEnabled);
  const isAnyPaymentAvailable = isRazorpayAvailable || isUpiAvailable || isCodAvailable;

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

  // Auto-fill editable city and state from 6-digit Indian pincode
  useEffect(() => {
    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setPincodeLookupNote('');
      return;
    }
    let cancelled = false;
    const applyMatch = (match: { city: string; state: string } | null) => {
      if (cancelled || !match) return;
      if (match.city) setCity(match.city);
      if (match.state) setStateName(match.state);
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.pincode;
        if (match.city) delete next.city;
        if (match.state) delete next.state;
        return next;
      });
      setPincodeLookupNote(
        match.city
          ? `Detected ${match.city}, ${match.state}. You can edit if needed.`
          : `Detected state: ${match.state}. Please enter your city.`,
      );
    };

    fetch(`/api/pincode/${cleanPin}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.state) {
          applyMatch({ city: String(data.city || ''), state: String(data.state) });
        } else {
          applyMatch(lookupIndianPincodeLocation(cleanPin));
        }
      })
      .catch(() => {
        applyMatch(lookupIndianPincodeLocation(cleanPin));
      });

    return () => {
      cancelled = true;
    };
  }, [pincode]);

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

  const validateCheckoutForm = () => {
    const errors: Record<string, string> = {};
    if (customerName.trim().length < 2) {
      errors.customerName = 'Please enter your full name.';
    }
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      errors.customerPhone = 'Enter a valid 10-digit mobile number.';
    }
    if (deliveryAddress.trim().length < 6) {
      errors.deliveryAddress = 'Enter your house/flat number, street, and landmark.';
    }
    const pinDigits = pincode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(pinDigits) || pinDigits.startsWith('0')) {
      errors.pincode = 'Enter a valid 6-digit Indian pincode.';
    }
    if (!city.trim()) {
      errors.city = 'Enter your city.';
    }
    if (!stateName.trim()) {
      errors.state = 'Enter your state.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCheckoutForm()) {
      setCheckoutError('Please fix the highlighted fields above before placing your order.');
      return;
    }
    setSubmitting(true);
    setCheckoutError('');

    try {
      let createdOrder = pendingRazorpayOrder;
      let paymentToken = pendingPaymentToken;
      if (!createdOrder || !paymentToken) {
        const giftSummary = giftWrapEnabled
          ? [
              `[Luxury Velvet Gift-Wrap (+₹${GIFT_WRAP_FEE_INR})]`,
              engravingInitials.trim() ? `Engraving: ${engravingInitials.trim()}` : '',
              giftMessage.trim() ? `Card: ${giftMessage.trim()}` : '',
            ]
              .filter(Boolean)
              .join(' | ')
          : '';
        const testerSummaryItems = items
          .filter((i) => i.testerVial?.trim())
          .map((i) => `${i.testerVial!.trim()} (with ${i.productName})`);
        const testerSummary =
          testerSummaryItems.length > 0
            ? `[Complimentary 1ml Testers: ${testerSummaryItems.join(', ')}]`
            : '';
        const combinedOrderNotes = [testerSummary, giftSummary, orderNotes.trim()]
          .filter(Boolean)
          .join('\n')
          .slice(0, 500);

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
            orderNotes: combinedOrderNotes,
            giftWrapEnabled,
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
              'Online payment is not available right now. Please pay via UPI Direct or try again later.',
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
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex justify-end bg-[#0B0E0D]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      onClick={onClose}
    >
      <motion.div
        ref={drawerRef}
        tabIndex={-1}
        initial={prefersReducedMotion ? false : { x: '100%', scale: 0.94, opacity: 0.85 }}
        animate={{ x: 0, scale: 1, opacity: 1 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%', scale: 0.96, opacity: 0.85 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 300, damping: 28, mass: 0.85 }
        }
        className="origin-right bg-[#F9F6F0] w-full max-w-lg h-full flex flex-col shadow-2xl border-l border-[#141715]/15 outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#0B3B2B]" />
            <h2 id="cart-drawer-title" className="font-display text-2xl font-semibold text-[#141715]">
              {step === 'bag'
                ? 'Your Bag'
                : step === 'checkout'
                ? 'Checkout'
                : 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#141715]/75 hover:bg-[#141715]/5 cursor-pointer"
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
                {confirmedOrder.orderNotes && (
                  <div className="flex justify-between gap-3 text-[#141715]/70">
                    <span className="shrink-0">Gift / Order Note</span>
                    <span className="text-right max-w-[260px] text-[#0B3B2B] font-medium whitespace-pre-line">
                      {confirmedOrder.orderNotes}
                    </span>
                  </div>
                )}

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
                  {(() => {
                    const confirmedGiftWrapCharge = Math.max(
                      0,
                      confirmedOrder.totalAmount -
                        (confirmedOrder.subtotal -
                          confirmedOrder.discountAmount +
                          confirmedOrder.deliveryCharge),
                    );
                    return confirmedGiftWrapCharge > 0 ? (
                      <div className="flex justify-between text-[#0B3B2B]">
                        <span>Luxury Velvet Gift-Wrap</span>
                        <span>+{formatINR(confirmedGiftWrapCharge)}</span>
                      </div>
                    ) : null;
                  })()}
                  <div className="flex justify-between text-[#141715]/70">
                    <span>All-India Delivery</span>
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
                      src={item.imageUrl || PRODUCT_PLACEHOLDER}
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
                      {item.testerVial && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#FFFDF7] border border-[#D4AF63]/50 px-2 py-0.5 text-[11px] font-medium text-[#7A5A1A]">
                          <span>Free 1ml tester: {item.testerVial}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-2">
                        <div className="inline-flex items-center border border-[#141715]/15 rounded-lg bg-[#F9F6F0]">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.productName}`}
                            onClick={() => onUpdateQty(item.variantId, item.quantity - 1)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#141715]/5 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-sm font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.productName}`}
                            onClick={() =>
                              onUpdateQty(
                                item.variantId,
                                Math.min(item.maxStock, item.quantity + 1),
                              )
                            }
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#141715]/5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.variantId)}
                          aria-label={`Remove ${item.productName}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#141715]/55 hover:text-[#991B1B] hover:bg-[#FEE2E2]/50 cursor-pointer"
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

              {/* Luxury Velvet Gift-Wrap Option */}
              <div
                className={`rounded-xl border transition-colors p-4 space-y-3 ${
                  giftWrapEnabled
                    ? 'bg-[#0B3B2B]/[0.04] border-[#0B3B2B]/35'
                    : 'bg-[#FFFFFF] border-[#141715]/10 hover:border-[#D4AF63]/60'
                }`}
              >
                <label
                  htmlFor="bag-gift-wrap"
                  className="flex items-start gap-3 cursor-pointer select-none"
                >
                  <input
                    id="bag-gift-wrap"
                    type="checkbox"
                    checked={giftWrapEnabled}
                    onChange={(e) => setGiftWrapEnabled(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded border-[#141715]/30 accent-[#0B3B2B] cursor-pointer shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141715]">
                        <Gift className="w-4 h-4 text-[#7A5A1A] shrink-0" />
                        <span>Luxury Velvet Gift-Wrap</span>
                      </span>
                      <span className="text-xs font-semibold text-[#0B3B2B] whitespace-nowrap tabular-nums">
                        +{formatINR(GIFT_WRAP_FEE_INR)}
                      </span>
                    </div>
                    <p className="text-xs text-[#141715]/65 mt-0.5 leading-relaxed">
                      Emerald velvet presentation pouch, gold ribbon seal, and custom engraving / handwritten gift card note.
                    </p>
                  </div>
                </label>

                {giftWrapEnabled && (
                  <div className="space-y-3 pt-3 border-t border-[#141715]/10">
                    <div>
                      <label
                        htmlFor="bag-engraving-initials"
                        className="block text-xs font-semibold text-[#141715]/80 mb-1"
                      >
                        Engraving Initials / Name Tag (Optional)
                      </label>
                      <input
                        id="bag-engraving-initials"
                        type="text"
                        maxLength={24}
                        value={engravingInitials}
                        onChange={(e) => setEngravingInitials(e.target.value)}
                        placeholder="e.g. A.K. or For Tariq"
                        className="w-full min-h-[44px] px-3.5 text-sm rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="bag-gift-message"
                          className="block text-xs font-semibold text-[#141715]/80"
                        >
                          Custom Gift Card &amp; Engraving Note
                        </label>
                        <div className="flex items-center gap-2 shrink-0">
                          {speechSupported && (
                            <select
                              aria-label="Dictation language"
                              value={dictationLang}
                              disabled={isDictating}
                              onChange={(e) =>
                                setDictationLang(e.target.value as 'en-IN' | 'hi-IN' | 'gu-IN')
                              }
                              className="text-[11px] font-medium text-[#141715]/75 bg-[#FFFFFF] border border-[#141715]/15 rounded px-1.5 py-0.5 cursor-pointer disabled:opacity-50"
                            >
                              <option value="en-IN">EN</option>
                              <option value="hi-IN">HI</option>
                              <option value="gu-IN">GU</option>
                            </select>
                          )}
                          <span className="text-[11px] text-[#141715]/50 tabular-nums">
                            {giftMessage.length}/180
                          </span>
                        </div>
                      </div>
                      <div className="relative">
                        <textarea
                          id="bag-gift-message"
                          rows={2}
                          maxLength={180}
                          value={giftMessage}
                          onChange={(e) => setGiftMessage(e.target.value)}
                          placeholder={
                            isDictating
                              ? 'Listening… speak your greeting note now'
                              : 'Write or dictate a personal wish or engraving note...'
                          }
                          className={`w-full pl-3.5 pr-12 py-2.5 text-sm rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] resize-none transition-colors ${
                            isDictating ? 'border-[#991B1B]/60 ring-1 ring-[#991B1B]/25' : 'border-[#141715]/15'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={handleToggleDictation}
                          aria-label={isDictating ? 'Stop voice dictation' : 'Dictate gift message'}
                          aria-pressed={isDictating}
                          title={isDictating ? 'Stop dictation' : 'Dictate with microphone'}
                          className={`absolute right-1.5 bottom-1.5 w-11 h-11 rounded-lg flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3B2B] ${
                            isDictating
                              ? 'bg-[#991B1B] text-[#FFFFFF] animate-pulse'
                              : 'bg-[#F1ECE1] text-[#0B3B2B] hover:bg-[#0B3B2B] hover:text-[#F9F6F0]'
                          }`}
                        >
                          {isDictating ? (
                            <Square className="w-4 h-4 fill-current" />
                          ) : (
                            <Mic className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {isDictating && (
                        <p className="mt-1 text-[11px] font-medium text-[#991B1B]">
                          Listening… tap the square button when you finish speaking.
                        </p>
                      )}
                      {dictationError && (
                        <p className="mt-1 text-[11px] text-[#991B1B]">{dictationError}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Express Guest Checkout Form */
            <form id="guest-checkout-form" onSubmit={handlePlaceOrder} noValidate className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm text-[#0B3B2B] font-medium">
                  Guest checkout — no account needed
                </span>
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="min-h-[44px] px-2 text-sm font-semibold underline text-[#141715]/75 hover:text-[#141715] cursor-pointer shrink-0"
                >
                  Edit Bag
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="chk-name" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (fieldErrors.customerName) setFieldErrors((p) => ({ ...p, customerName: '' }));
                    }}
                    placeholder="Your full name"
                    className={`w-full min-h-[44px] px-3.5 text-base rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] ${
                      fieldErrors.customerName ? 'border-[#991B1B]' : 'border-[#141715]/15'
                    }`}
                  />
                  {fieldErrors.customerName && (
                    <p className="mt-1 text-xs text-[#991B1B]">{fieldErrors.customerName}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="chk-phone" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      if (fieldErrors.customerPhone) setFieldErrors((p) => ({ ...p, customerPhone: '' }));
                    }}
                    placeholder="10-digit mobile number"
                    className={`w-full min-h-[44px] px-3.5 text-base rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] tabular-nums ${
                      fieldErrors.customerPhone ? 'border-[#991B1B]' : 'border-[#141715]/15'
                    }`}
                  />
                  {fieldErrors.customerPhone && (
                    <p className="mt-1 text-xs text-[#991B1B]">{fieldErrors.customerPhone}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="chk-address" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                  Delivery Address *
                </label>
                <textarea
                  id="chk-address"
                  rows={2}
                  autoComplete="street-address"
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    if (fieldErrors.deliveryAddress) setFieldErrors((p) => ({ ...p, deliveryAddress: '' }));
                  }}
                  placeholder="House/Flat No, Street, Landmark"
                  className={`w-full px-3.5 py-2.5 text-base rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] ${
                    fieldErrors.deliveryAddress ? 'border-[#991B1B]' : 'border-[#141715]/15'
                  }`}
                />
                {fieldErrors.deliveryAddress && (
                  <p className="mt-1 text-xs text-[#991B1B]">{fieldErrors.deliveryAddress}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-pincode" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                  Pincode *
                </label>
                <input
                  id="chk-pincode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="postal-code"
                  value={pincode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setPincode(digits);
                    if (fieldErrors.pincode) setFieldErrors((p) => ({ ...p, pincode: '' }));
                  }}
                  placeholder="6-digit pincode (auto-fills city & state)"
                  className={`w-full min-h-[44px] px-3.5 text-base rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] tabular-nums ${
                    fieldErrors.pincode ? 'border-[#991B1B]' : 'border-[#141715]/15'
                  }`}
                />
                {fieldErrors.pincode ? (
                  <p className="mt-1 text-xs text-[#991B1B]">{fieldErrors.pincode}</p>
                ) : pincodeLookupNote ? (
                  <p className="mt-1 text-xs text-[#0B3B2B]">{pincodeLookupNote}</p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="chk-city" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                    City *
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    autoComplete="address-level2"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: '' }));
                    }}
                    placeholder="City"
                    className={`w-full min-h-[44px] px-3.5 text-base rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] ${
                      fieldErrors.city ? 'border-[#991B1B]' : 'border-[#141715]/15'
                    }`}
                  />
                  {fieldErrors.city && (
                    <p className="mt-1 text-xs text-[#991B1B]">{fieldErrors.city}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="chk-state" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                    State *
                  </label>
                  <input
                    id="chk-state"
                    type="text"
                    autoComplete="address-level1"
                    value={stateName}
                    onChange={(e) => {
                      setStateName(e.target.value);
                      if (fieldErrors.state) setFieldErrors((p) => ({ ...p, state: '' }));
                    }}
                    placeholder="State"
                    className={`w-full min-h-[44px] px-3.5 text-base rounded-lg border bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B] ${
                      fieldErrors.state ? 'border-[#991B1B]' : 'border-[#141715]/15'
                    }`}
                  />
                  {fieldErrors.state && (
                    <p className="mt-1 text-xs text-[#991B1B]">{fieldErrors.state}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="chk-notes" className="block text-sm font-semibold text-[#141715]/80 mb-1">
                  Delivery Notes (Optional)
                </label>
                <input
                  id="chk-notes"
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Preferred delivery timing or landmark"
                  className="w-full min-h-[44px] px-3.5 text-base rounded-lg border border-[#141715]/15 bg-[#FFFFFF] focus:outline-none focus:border-[#0B3B2B]"
                />
              </div>

              {giftWrapEnabled && (
                <div className="bg-[#0B3B2B]/[0.05] border border-[#0B3B2B]/20 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2 min-w-0">
                    <Gift className="w-4 h-4 text-[#7A5A1A] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0B3B2B] tabular-nums">
                        Luxury Velvet Gift-Wrap Added (+{formatINR(GIFT_WRAP_FEE_INR)})
                      </div>
                      {(engravingInitials.trim() || giftMessage.trim()) && (
                        <p className="text-[#141715]/75 mt-0.5 break-words">
                          {engravingInitials.trim() ? `Engraving: ${engravingInitials.trim()}` : ''}
                          {engravingInitials.trim() && giftMessage.trim() ? ' · ' : ''}
                          {giftMessage.trim() ? `“${giftMessage.trim()}”` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep('bag')}
                    className="text-[#0B3B2B] font-semibold underline shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              )}

              {/* Payment Method */}
              <div className="space-y-2.5 pt-2">
                <label className="block text-sm font-semibold text-[#141715]/80">
                  Payment Method
                </label>
                <div className="grid grid-cols-1 gap-2.5">
                  {isRazorpayAvailable && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('RAZORPAY')}
                      className={`min-h-[56px] p-3.5 text-left rounded-xl border text-sm flex items-center gap-3 cursor-pointer ${
                        paymentMethod === 'RAZORPAY'
                          ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                          : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]'
                      }`}
                    >
                      <CreditCard className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold">Razorpay (UPI / Card / Netbanking)</div>
                        <div className="text-xs opacity-80 mt-0.5">
                          {razorpayConfigured
                            ? 'Pay securely online via Visa, Mastercard, RuPay, or UPI'
                            : 'Temporarily unavailable right now'}
                        </div>
                      </div>
                    </button>
                  )}

                  {isUpiAvailable && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('UPI')}
                    className={`min-h-[56px] p-3.5 text-left rounded-xl border text-sm flex items-center gap-3 cursor-pointer ${
                      paymentMethod === 'UPI'
                        ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                        : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]'
                    }`}
                  >
                    <Smartphone className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold">UPI Direct (GPay / PhonePe / Paytm)</div>
                      <div className="text-xs opacity-80 mt-0.5">
                        Scan QR code and send payment screenshot on WhatsApp
                      </div>
                    </div>
                  </button>
                  )}

                  {settings.codEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('COD')}
                      className={`min-h-[56px] p-3.5 text-left rounded-xl border text-sm flex items-center gap-3 cursor-pointer ${
                        paymentMethod === 'COD'
                          ? 'bg-[#0B3B2B] text-[#F9F6F0] border-[#0B3B2B]'
                          : 'bg-[#FFFFFF] text-[#141715] border-[#141715]/15 hover:border-[#0B3B2B]'
                      }`}
                    >
                      <Banknote className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold">Cash on Delivery (COD)</div>
                        <div className="text-xs opacity-80 mt-0.5">
                          Pay in cash when your parcel arrives
                        </div>
                      </div>
                    </button>
                  )}
                </div>

                {!isAnyPaymentAvailable && (
                  <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-3 py-2 rounded-lg">
                    Online ordering is not open yet. Please check back soon.
                  </p>
                )}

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
                      UPI Direct is not available right now. Please choose another payment method.
                    </p>
                  )
                )}

                {paymentMethod === 'RAZORPAY' && !razorpayConfigured && (
                  <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-3 py-2 rounded-lg">
                    Online card and UPI payment is not available right now. Please choose UPI Direct for immediate ordering.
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
            {/* Discount code. The server checks it against the bag, and the order route checks it again. */}
            <div className="space-y-1.5">
              {appliedCoupon ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#0B3B2B]/20 bg-[#0B3B2B]/5 px-3 py-2 text-xs text-[#0B3B2B]">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold tracking-wide">{appliedCoupon.code}</span> applied
                  </span>
                  <button type="button" onClick={removeCoupon} className="shrink-0 font-medium underline underline-offset-2">
                    Remove
                  </button>
                </div>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void applyCouponCode(couponInput);
                  }}
                >
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
                    placeholder="Discount code"
                    aria-label="Discount code"
                    maxLength={32}
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 rounded-md border border-[#141715]/15 px-3 py-2 text-xs tracking-wide focus:outline-none focus:border-[#0B3B2B]"
                  />
                  <button
                    type="submit"
                    disabled={couponBusy || !couponInput.trim()}
                    className="shrink-0 rounded-md border border-[#141715]/20 px-3 py-2 text-xs font-semibold text-[#141715] hover:bg-[#141715]/5 disabled:opacity-40"
                  >
                    {couponBusy ? 'Checking…' : 'Apply'}
                  </button>
                </form>
              )}
              {couponMessage && (
                <p role="status" className={`text-xs ${appliedCoupon ? 'text-[#0B3B2B]' : 'text-[#991B1B]'}`}>
                  {couponMessage}
                </p>
              )}
            </div>
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-[#141715]/70">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#0B3B2B]">
                  <span>Coupon{appliedCoupon ? ` (${appliedCoupon.code})` : ''}</span>
                  <span className="font-medium tabular-nums">−{formatINR(discountAmount)}</span>
                </div>
              )}
              {giftWrapEnabled && (
                <div className="flex justify-between text-[#0B3B2B]">
                  <span className="inline-flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5 text-[#7A5A1A]" />
                    Luxury Velvet Gift-Wrap
                  </span>
                  <span className="font-medium tabular-nums">+{formatINR(giftWrapCharge)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#141715]/70">
                <span>All-India Delivery</span>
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
                className="btn-primary w-full"
              >
                Proceed to Checkout →
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  type="submit"
                  form="guest-checkout-form"
                  disabled={submitting || !isAnyPaymentAvailable || (paymentMethod === 'UPI' && !isUpiAvailable)}
                  className="btn-primary w-full tabular-nums"
                >
                  {submitting
                    ? 'Processing...'
                    : !isAnyPaymentAvailable
                    ? 'Ordering not open yet'
                    : paymentMethod === 'RAZORPAY'
                    ? `Pay with Razorpay · ${formatINR(totalAmount)}`
                    : paymentMethod === 'COD'
                    ? `Place COD Order · ${formatINR(totalAmount)}`
                    : `Place Order & Verify on WhatsApp · ${formatINR(totalAmount)}`}
                </button>
                <p className="text-xs text-center text-[#141715]/60">
                  Prices and delivery charges are confirmed before your order is placed.
                </p>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
