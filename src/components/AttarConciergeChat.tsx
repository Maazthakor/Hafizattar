import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  MessageCircle,
  PackageSearch,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getQuickReplies,
  getWelcomeMessage,
  respondOfflineConcierge,
  type ConciergeLang,
  type QuickReplyChip,
} from '../lib/conciergeEngine';
import { formatINR, getResponsiveSrcSet } from '../lib/imageUtils';
import { estimateDeliveryByPincode, type PincodeEstimate } from '../lib/storeLogic';
import type {
  ConciergeFaqDTO,
  ProductDTO,
  ProductVariantDTO,
  ShopSettingsDTO,
} from '../types/store';

interface AttarConciergeChatProps {
  products: ProductDTO[];
  faqs: ConciergeFaqDTO[];
  settings: ShopSettingsDTO;
  razorpayConfigured: boolean;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (
    product: ProductDTO,
    variant: ProductVariantDTO,
    qty: number,
    sourceEl?: HTMLElement | null,
  ) => void;
  onOpenDetail: (product: ProductDTO, initialSize?: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  productIds?: number[];
  quickReplies?: QuickReplyChip[];
  suggestWhatsApp?: boolean;
  suggestedAction?: 'track' | 'pincode' | 'none';
}

interface TrackedOrderSummary {
  orderCode: string;
  orderStatus: string;
  paymentStatus: string;
  totalAmount: number;
  courierName?: string;
  trackingNumber?: string;
}

const HISTORY_KEY = 'al_hafiz_concierge_history_v1';
const LANG_KEY = 'al_hafiz_concierge_lang_v1';

const LANG_OPTIONS: Array<{ id: ConciergeLang; label: string }> = [
  { id: 'en', label: 'EN' },
  { id: 'hi', label: 'हिं' },
  { id: 'gu', label: 'ગુજ' },
];

export function AttarConciergeChat({
  products,
  faqs,
  settings,
  razorpayConfigured,
  isOpen,
  onClose,
  onAddToCart,
  onOpenDetail,
}: AttarConciergeChatProps) {
  const [lang, setLang] = useState<ConciergeLang>(() => {
    try {
      const saved = sessionStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'hi' || saved === 'gu') return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = sessionStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [
      {
        id: 'welcome',
        role: 'assistant',
        text: getWelcomeMessage(settings.shopName, 'en'),
        quickReplies: getQuickReplies('en'),
      },
    ];
  });

  const [input, setInput] = useState('');
  const [lastUserText, setLastUserText] = useState('');

  // Inline tool states
  const [showPincodeTool, setShowPincodeTool] = useState(false);
  const [pincodeValue, setPincodeValue] = useState('');
  const [pincodeResult, setPincodeResult] = useState<PincodeEstimate | null>(null);
  const [pincodeError, setPincodeError] = useState('');

  const [showTrackTool, setShowTrackTool] = useState(false);
  const [trackCode, setTrackCode] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackResult, setTrackResult] = useState<TrackedOrderSummary | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const productById = useMemo(() => {
    const map = new Map<number, ProductDTO>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  useEffect(() => {
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      sessionStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 100);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, showPincodeTool, showTrackTool, pincodeResult, trackResult, isOpen]);

  const handleLanguageSwitch = (nextLang: ConciergeLang) => {
    setLang(nextLang);
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [
          {
            id: 'welcome',
            role: 'assistant',
            text: getWelcomeMessage(settings.shopName, nextLang),
            quickReplies: getQuickReplies(nextLang),
          },
        ];
      }
      return prev;
    });
  };

  const handleReset = () => {
    const fresh: ChatMessage[] = [
      {
        id: 'welcome',
        role: 'assistant',
        text: getWelcomeMessage(settings.shopName, lang),
        quickReplies: getQuickReplies(lang),
      },
    ];
    setMessages(fresh);
    setInput('');
    setShowPincodeTool(false);
    setPincodeResult(null);
    setPincodeError('');
    setShowTrackTool(false);
    setTrackResult(null);
    setTrackError('');
    setLastUserText('');
  };

  const sendMessage = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };

    const reply = respondOfflineConcierge(text, {
      products,
      faqs,
      settings,
      lang,
      razorpayConfigured,
    });

    const assistantMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      text: reply.text,
      productIds: reply.productIds,
      quickReplies: reply.quickReplies,
      suggestWhatsApp: reply.suggestWhatsApp,
      suggestedAction: reply.suggestedAction,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setLastUserText(text);
    setInput('');

    if (reply.suggestedAction === 'pincode') {
      setShowPincodeTool(true);
      setShowTrackTool(false);
      // Auto-check if message already contained a 6-digit pincode
      const pinMatch = text.match(/\b([1-9]\d{5})\b/);
      if (pinMatch?.[1]) {
        setPincodeValue(pinMatch[1]);
        const est = estimateDeliveryByPincode(pinMatch[1], new Date(), settings);
        setPincodeResult(est);
        setPincodeError(est ? '' : 'Please enter a valid 6-digit Indian pincode.');
      }
    } else if (reply.suggestedAction === 'track') {
      setShowTrackTool(true);
      setShowPincodeTool(false);
    }
  };

  const handleCheckPincode = (e: React.FormEvent) => {
    e.preventDefault();
    const est = estimateDeliveryByPincode(pincodeValue, new Date(), settings);
    if (!est) {
      setPincodeResult(null);
      setPincodeError('Please enter a valid 6-digit Indian pincode.');
      return;
    }
    setPincodeError('');
    setPincodeResult(est);
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackCode.trim().toUpperCase();
    const phone = trackPhone.replace(/\D/g, '');
    if (!code || phone.length < 10) {
      setTrackError('Enter your order code (e.g. AHP-...) and 10-digit mobile number.');
      return;
    }
    setTrackLoading(true);
    setTrackError('');
    setTrackResult(null);
    try {
      // The phone number goes in the request body, not the URL, so it stays out of access logs.
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No matching order found.');
      }
      setTrackResult(data.order as TrackedOrderSummary);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Unable to track order right now.');
    } finally {
      setTrackLoading(false);
    }
  };

  const buildWhatsAppUrl = (extraText?: string) => {
    const context =
      extraText || lastUserText || 'I would like fragrance advice or help with an order.';
    const message = `Assalamu Alaikum ${settings.shopName}, ${context}`;
    return `https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent(message)}`;
  };

  const hasWhatsApp = Boolean(settings.whatsappNumber.replace(/\D/g, ''));

  if (!isOpen) return null;

  return (
    <aside
      role="dialog"
      aria-label={`${settings.shopName} Help Chat`}
      className="modal-enter fixed bottom-20 right-4 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[390px] h-[min(570px,calc(100vh-7rem))] rounded-2xl bg-[#F9F6F0] border border-[#141715]/15 shadow-2xl flex flex-col overflow-hidden no-print"
    >
      {/* Header */}
      <div className="bg-[#0B3B2B] text-[#F9F6F0] px-4 py-3 flex items-center justify-between gap-2 border-b border-[#D4AF63]/30 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#0B0E0D]/40 border border-[#D4AF63]/50 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#D4AF63]" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-semibold leading-tight truncate">
              Help Chat
            </div>
            <div className="text-[11px] text-[#F9F6F0]/75 truncate">
              Instant offline helper
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {/* EN / हिं / ગુજ Language Toggle */}
          <div className="flex items-center bg-[#0B0E0D]/35 rounded-lg p-0.5 border border-[#D4AF63]/25 mr-1">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleLanguageSwitch(opt.id)}
                className={`px-1.5 py-0.5 text-[10px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  lang === opt.id
                    ? 'bg-[#D4AF63] text-[#0B0E0D]'
                    : 'text-[#F9F6F0]/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Start new conversation"
            title="New conversation"
            className="p-1.5 rounded-lg text-[#F9F6F0]/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Help Chat"
            className="p-1.5 rounded-lg text-[#F9F6F0]/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Conversation Area */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
        {messages.map((msg, idx) => {
          const isLast = idx === messages.length - 1;
          const matchedProducts = (msg.productIds ?? [])
            .map((id) => productById.get(id))
            .filter((p): p is ProductDTO => p !== undefined && p.isActive && p.variants.some((v) => v.stockQuantity > 0));

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} gap-2`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  msg.role === 'user'
                    ? 'bg-[#0B3B2B] text-[#F9F6F0] rounded-br-sm'
                    : 'bg-[#FFFFFF] text-[#141715] border border-[#141715]/10 rounded-bl-sm shadow-xs'
                }`}
              >
                {msg.text}
              </div>

              {/* Verified In-Stock Product Cards */}
              {matchedProducts.length > 0 && (
                <div className="w-full space-y-2">
                  {matchedProducts.map((product) => {
                    const firstInStock =
                      product.variants.find((v) => v.stockQuantity > 0) ?? product.variants[0];
                    const imgUrl = product.images[0]?.url;
                    return (
                      <div
                        key={product.id}
                        className="bg-[#FFFFFF] border border-[#141715]/12 rounded-xl p-2.5 flex items-center gap-2.5 hover:border-[#D4AF63]/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenDetail(product, firstInStock?.sizeLabel)}
                          className="w-12 h-12 rounded-lg overflow-hidden bg-[#F1ECE1] shrink-0 cursor-pointer"
                          aria-label={`View ${product.name}`}
                        >
                          {imgUrl && (
                            <img
                              src={imgUrl}
                              srcSet={getResponsiveSrcSet(imgUrl)}
                              sizes="48px"
                              loading="lazy"
                              alt={product.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="font-display text-sm font-semibold text-[#141715] truncate">
                            {product.name}
                          </div>
                          <div className="text-[11px] text-[#141715]/60 truncate tabular-nums">
                            {product.fragranceFamily}
                            {firstInStock ? ` · ${firstInStock.sizeLabel} · ${formatINR(firstInStock.price)}` : ''}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(product, firstInStock?.sizeLabel)}
                            className="px-2.5 py-1 text-[11px] font-medium text-[#141715] border border-[#141715]/15 rounded-md hover:border-[#0B3B2B] cursor-pointer whitespace-nowrap"
                          >
                            View
                          </button>
                          {firstInStock && firstInStock.stockQuantity > 0 && (
                            <button
                              type="button"
                              onClick={(e) =>
                                onAddToCart(product, firstInStock, 1, e.currentTarget)
                              }
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-md hover:bg-[#092A20] transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Contextual WhatsApp Handoff */}
              {msg.suggestWhatsApp && hasWhatsApp && (
                <a
                  href={buildWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B3B2B] text-[#F9F6F0] text-[11px] font-semibold hover:bg-[#092A20] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#D4AF63]" />
                  <span>Chat on WhatsApp</span>
                </a>
              )}

              {/* Quick-Reply Chips on Every Answer (shown cleanly on the latest assistant message) */}
              {msg.role === 'assistant' && isLast && msg.quickReplies && msg.quickReplies.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {msg.quickReplies.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        if (chip.action === 'pincode') {
                          setShowPincodeTool(true);
                          setShowTrackTool(false);
                        } else if (chip.action === 'track') {
                          setShowTrackTool(true);
                          setShowPincodeTool(false);
                        } else {
                          sendMessage(chip.query);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#141715]/15 text-[11px] font-medium text-[#141715]/85 hover:border-[#0B3B2B] hover:text-[#0B3B2B] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Inline Pincode Estimator */}
        {showPincodeTool && (
          <form
            onSubmit={handleCheckPincode}
            className="bg-[#FFFFFF] border border-[#D4AF63]/50 rounded-xl p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B3B2B]">
                <MapPin className="w-3.5 h-3.5 text-[#8E6923]" />
                <span>Estimated Delivery by Pincode</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPincodeTool(false);
                  setPincodeResult(null);
                  setPincodeError('');
                }}
                className="text-[#141715]/50 hover:text-[#141715] cursor-pointer"
                aria-label="Close pincode checker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincodeValue}
                onChange={(e) => setPincodeValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="e.g. 395003"
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B] tabular-nums"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] cursor-pointer whitespace-nowrap"
              >
                Check
              </button>
            </div>
            {pincodeError && <p className="text-[11px] text-red-700">{pincodeError}</p>}
            {pincodeResult && (
              <div className="text-[11px] bg-[#F9F6F0] rounded-lg p-2 border border-[#0B3B2B]/15 text-[#141715] space-y-0.5">
                <div className="font-semibold text-[#0B3B2B]">
                  {pincodeResult.region}
                </div>
                <div className="text-[#141715]/75">
                  Estimated arrival: <strong>{pincodeResult.estimatedDateRange}</strong> ({pincodeResult.estimatedDays}). This is an estimate, not a guarantee.
                </div>
              </div>
            )}
          </form>
        )}

        {/* Inline Order Tracker */}
        {showTrackTool && (
          <form
            onSubmit={handleTrackOrder}
            className="bg-[#FFFFFF] border border-[#D4AF63]/50 rounded-xl p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B3B2B]">
                <PackageSearch className="w-3.5 h-3.5 text-[#8E6923]" />
                <span>Track Guest Order</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTrackTool(false);
                  setTrackResult(null);
                  setTrackError('');
                }}
                className="text-[#141715]/50 hover:text-[#141715] cursor-pointer"
                aria-label="Close order tracker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
              placeholder="Order Code (e.g. AHP-123ABC)"
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            />
            <div className="flex gap-2">
              <input
                type="tel"
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="10-digit Mobile Number"
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B] tabular-nums"
              />
              <button
                type="submit"
                disabled={trackLoading}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-lg hover:bg-[#092A20] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {trackLoading ? '...' : 'Track'}
              </button>
            </div>
            {trackError && <p className="text-[11px] text-red-700">{trackError}</p>}
            {trackResult && (
              <div className="text-[11px] bg-[#F9F6F0] rounded-lg p-2.5 border border-[#0B3B2B]/15 text-[#141715] space-y-1">
                <div className="flex items-center justify-between font-semibold">
                  <span>{trackResult.orderCode}</span>
                  <span className="text-[#0B3B2B]">{trackResult.orderStatus}</span>
                </div>
                <div className="text-[#141715]/70 tabular-nums">
                  Total: {formatINR(trackResult.totalAmount)} · Payment: {trackResult.paymentStatus}
                </div>
                {trackResult.trackingNumber && (
                  <div className="text-[#141715]/75">
                    {trackResult.courierName || 'Courier'}: {trackResult.trackingNumber}
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        <div ref={endRef} />
      </div>

      {/* Utility Strip */}
      <div className="px-3.5 py-1.5 border-t border-[#141715]/8 bg-[#F4EFE5] flex items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setShowPincodeTool((prev) => !prev);
              setShowTrackTool(false);
            }}
            className="text-[#141715]/75 hover:text-[#0B3B2B] font-medium cursor-pointer whitespace-nowrap"
          >
            Pincode
          </button>
          <button
            type="button"
            onClick={() => {
              setShowTrackTool((prev) => !prev);
              setShowPincodeTool(false);
            }}
            className="text-[#141715]/75 hover:text-[#0B3B2B] font-medium cursor-pointer whitespace-nowrap"
          >
            Track Order
          </button>
        </div>
        {hasWhatsApp && (
          <a
            href={buildWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#0B3B2B] font-semibold hover:underline whitespace-nowrap"
          >
            <MessageCircle className="w-3 h-3" />
            <span>WhatsApp</span>
          </a>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-2.5 bg-[#FFFFFF] border-t border-[#141715]/10 flex items-center gap-2 shrink-0"
      >
        <input
          ref={inputRef}
          type="text"
          maxLength={300}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            lang === 'hi'
              ? 'इत्र, बजट, ऑफर या डिलीवरी पूछें...'
              : lang === 'gu'
              ? 'અત્તર, બજેટ, ઑફર અથવા ડિલિવરી પૂછો...'
              : 'Ask about oud, budget, offers, or delivery...'
          }
          className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#F9F6F0] border border-[#141715]/15 text-[#141715] placeholder:text-[#141715]/45 focus:outline-none focus:border-[#0B3B2B]"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          aria-label="Send message"
          className="w-9 h-9 rounded-xl bg-[#0B3B2B] text-[#F9F6F0] flex items-center justify-center hover:bg-[#092A20] disabled:opacity-45 transition-colors cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
}
