import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { ShopSettingsDTO } from '../types/store';

export type PolicyKey = 'privacy' | 'refund' | 'shipping' | 'terms';

interface PolicyModalProps {
  policy: PolicyKey;
  settings: ShopSettingsDTO;
  onSelectPolicy: (policy: PolicyKey) => void;
  onClose: () => void;
}

const POLICY_TABS: Array<{ id: PolicyKey; label: string }> = [
  { id: 'shipping', label: 'Shipping & Delivery' },
  { id: 'refund', label: 'Refund & Cancellation' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms of Service' },
];

export function PolicyModal({
  policy,
  settings,
  onSelectPolicy,
  onClose,
}: PolicyModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const shopName = settings.shopName || 'Al-Hafiz Perfume';
  const email = settings.supportEmail || 'support@alhafizperfume.in';
  const address = settings.address || 'India';
  const whatsapp = settings.whatsappNumber ? `+${settings.whatsappNumber}` : 'our WhatsApp concierge';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${shopName} Store Policies`}
      onClick={onClose}
    >
      <div
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-medium text-[#8E6923]">{shopName}</p>
            <h2 className="font-display text-2xl font-semibold text-[#141715]">
              Store Policies
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policies"
            className="p-2 rounded-lg text-[#141715]/70 hover:bg-[#141715]/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 bg-[#FFFFFF] border-b border-[#141715]/8 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {POLICY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectPolicy(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                policy === tab.id
                  ? 'bg-[#0B3B2B] text-[#F9F6F0]'
                  : 'bg-[#F1ECE1] text-[#141715]/75 hover:text-[#141715]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm text-[#141715]/80 leading-relaxed">
          {policy === 'shipping' && (
            <>
              <h3 className="font-display text-xl font-semibold text-[#141715]">
                Shipping & Delivery Policy
              </h3>
              <p>
                Orders placed at {shopName} are hand-packed in protective cushioning and sealed glass flacons to prevent leakage during transit across India.
              </p>
              <div className="space-y-2.5 text-xs sm:text-sm">
                <p>
                  <strong>Dispatch Time:</strong> Confirmed orders are dispatched within 1–2 business days (excluding Sundays and public holidays). Orders placed via UPI Direct are dispatched after bank verification of the transaction reference.
                </p>
                <p>
                  <strong>Estimated Delivery:</strong> 2–4 business days for metro cities and 4–7 business days for other serviceable Indian pincodes.
                </p>
                <p>
                  <strong>Shipping Charges:</strong> Delivery charges (currently ₹{settings.standardDeliveryCharge} standard) are displayed transparently before payment at checkout.
                </p>
                <p>
                  <strong>Order Tracking:</strong> Use the “Track Order” button on our storefront with your Order ID and mobile number, or message us on WhatsApp at {whatsapp}.
                </p>
              </div>
            </>
          )}

          {policy === 'refund' && (
            <>
              <h3 className="font-display text-xl font-semibold text-[#141715]">
                Refund, Return & Cancellation Policy
              </h3>
              <p>
                Because attars and perfume oils are personal hygiene and fine-fragrance goods, opened or used flacons cannot be returned once the seal is broken.
              </p>
              <div className="space-y-2.5 text-xs sm:text-sm">
                <p>
                  <strong>Order Cancellations:</strong> You may cancel an order before it has been dispatched by contacting {email} or WhatsApp {whatsapp} with your Order ID.
                </p>
                <p>
                  <strong>Damaged, Leaking, or Incorrect Items:</strong> If your parcel arrives damaged, leaking, or with the wrong item, share clear unboxing photos or a short unboxing video within 48 hours of delivery. We will arrange a free replacement or full refund.
                </p>
                <p>
                  <strong>Refund Processing Time:</strong> Approved refunds for online payments are returned to your original payment method (card, UPI, or bank account) within 5–7 business days via Razorpay or direct bank transfer.
                </p>
              </div>
            </>
          )}

          {policy === 'privacy' && (
            <>
              <h3 className="font-display text-xl font-semibold text-[#141715]">
                Privacy Policy
              </h3>
              <p>
                {shopName} respects your privacy. We collect only the details needed to fulfill your order, answer questions, and keep you informed about deliveries.
              </p>
              <div className="space-y-2.5 text-xs sm:text-sm">
                <p>
                  <strong>Information We Collect:</strong> Your name, mobile number, delivery address, city, state, pincode, and optional order notes during guest checkout. Optional email addresses are collected only when you subscribe to newsletter alerts.
                </p>
                <p>
                  <strong>Payment Security:</strong> Card, netbanking, and Razorpay UPI payments are processed securely on Razorpay’s encrypted checkout. {shopName} never stores your card number, CVV, or bank PIN.
                </p>
                <p>
                  <strong>How We Use Your Data:</strong> Strictly for packing, shipping, order updates, customer support, and fraud prevention. We never sell or rent your personal information to third parties.
                </p>
                <p>
                  <strong>Contact & Data Deletion:</strong> To request removal or correction of your order contact details, write to {email}.
                </p>
              </div>
            </>
          )}

          {policy === 'terms' && (
            <>
              <h3 className="font-display text-xl font-semibold text-[#141715]">
                Terms of Service
              </h3>
              <p>
                By placing an order on {shopName}, you agree to provide accurate delivery and contact information and to follow the policies listed below.
              </p>
              <div className="space-y-2.5 text-xs sm:text-sm">
                <p>
                  <strong>Pricing & Availability:</strong> All prices are listed in Indian Rupees (INR). Final order totals are locked on the server at checkout. Limited-batch oils are subject to available stock.
                </p>
                <p>
                  <strong>Product Variations:</strong> Pure botanical attars are distilled from natural harvests, so slight natural variations in color or aroma depth may occur between batches.
                </p>
                <p>
                  <strong>Business Contact:</strong> {shopName} · {address} · Email: {email} · WhatsApp: {whatsapp}.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
