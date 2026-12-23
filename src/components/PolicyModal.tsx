import { useRef, type ReactNode } from 'react';
import { FileCheck2, Mail, MapPin, MessageCircle, Scale, ShieldCheck, Truck, X } from 'lucide-react';
import { useFocusTrap } from '../lib/useFocusTrap';
import { fillShopName, textToSections, type SiteContent } from '../lib/siteContent';
import { RichText } from './RichText';
import type { ShopSettingsDTO } from '../types/store';

export type PolicyKey = 'privacy' | 'refund' | 'shipping' | 'terms';

export const POLICY_TEXT_KEYS = {
  refund: 'policyRefundText',
  shipping: 'policyShippingText',
  privacy: 'policyPrivacyText',
  terms: 'policyTermsText',
} as const;

type PolicyContent = Pick<SiteContent, 'policyEffectiveDate' | (typeof POLICY_TEXT_KEYS)[PolicyKey]>;

const POLICY_HEADINGS = {
  refund: { Icon: FileCheck2, kicker: 'Consumer Policy', title: 'Refund, Return & Cancellation Policy' },
  shipping: { Icon: Truck, kicker: 'Fulfillment & Delivery', title: 'Shipping & Delivery Policy' },
  privacy: { Icon: ShieldCheck, kicker: 'Data Protection (DPDP Act, 2023)', title: 'Privacy Policy' },
  terms: { Icon: Scale, kicker: 'E-Commerce Terms & Disclosures', title: 'Terms & Conditions' },
};

interface PolicyModalProps {
  policy: PolicyKey;
  settings: ShopSettingsDTO;
  content: PolicyContent;
  onSelectPolicy: (policy: PolicyKey) => void;
  onClose: () => void;
}

const POLICY_TABS: Array<{ id: PolicyKey; label: string }> = [
  { id: 'refund', label: 'Refunds & Returns' },
  { id: 'shipping', label: 'Shipping' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'terms', label: 'Terms & Legal' },
];

function PolicySection({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2 pt-4 border-t border-[#141715]/10 first:border-t-0 first:pt-0">
      <h4 className="font-display text-lg font-semibold text-[#141715]">
        {number}. {title}
      </h4>
      <div className="space-y-2 text-sm sm:text-[15px] text-[#141715]/85 leading-relaxed">
        {children}
      </div>
    </section>
  );
}

/** One policy's text: the shopkeeper's own wording when saved, otherwise the standard one. */
export function PolicyBody({
  policy,
  settings,
  content,
}: Pick<PolicyModalProps, 'policy' | 'settings' | 'content'>) {
  const effectiveDate = content.policyEffectiveDate;
  const shopName = settings.shopName?.trim() || 'Al-Hafiz Perfume';
  const email = settings.supportEmail?.trim() || '';
  const storeState = settings.storeState?.trim() || 'Gujarat';
  const address = settings.address?.trim() || `${storeState}, India`;
  const whatsappDigits = (settings.whatsappNumber || '').replace(/\D/g, '');
  const whatsappDisplay = whatsappDigits ? `+${whatsappDigits}` : '';
  const phoneDisplay = settings.phoneDisplay?.trim() || whatsappDisplay;
  const businessHours = settings.businessHours?.trim() || 'Monday – Saturday, 10:00 AM – 7:00 PM IST';
  const sameStateDays = settings.sameStateDeliveryDays?.trim() || '2–4';
  const otherStateDays = settings.otherStateDeliveryDays?.trim() || '4–7';

  const renderSupportChannel = (contextLabel = 'our customer support desk') => {
    if (email && whatsappDigits) {
      return (
        <>
          {contextLabel} at{' '}
          <a href={`mailto:${email}`} className="font-medium text-[#0B3B2B] underline underline-offset-2">
            {email}
          </a>{' '}
          or WhatsApp{' '}
          <a
            href={`https://wa.me/${whatsappDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0B3B2B] underline underline-offset-2"
          >
            {whatsappDisplay}
          </a>
        </>
      );
    }
    if (email) {
      return (
        <>
          {contextLabel} at{' '}
          <a href={`mailto:${email}`} className="font-medium text-[#0B3B2B] underline underline-offset-2">
            {email}
          </a>
        </>
      );
    }
    if (whatsappDigits) {
      return (
        <>
          {contextLabel} on WhatsApp at{' '}
          <a
            href={`https://wa.me/${whatsappDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0B3B2B] underline underline-offset-2"
          >
            {whatsappDisplay}
          </a>
        </>
      );
    }
    return <>{contextLabel} via the Track Order status desk on this storefront</>;
  };

  const customText = content[POLICY_TEXT_KEYS[policy]].trim();
  if (customText) {
    const { Icon, kicker, title } = POLICY_HEADINGS[policy];
    let number = 0;
    return (
      <>
        <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B3B2B] uppercase tracking-wider">
                <Icon className="w-4 h-4" />
                {kicker}
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mt-1">{title}</h3>
            </div>
            {effectiveDate && (
              <span className="text-xs font-medium text-[#141715]/60">Effective: {effectiveDate}</span>
            )}
          </div>
        </div>
        <div className="space-y-4">
          {textToSections(fillShopName(customText, shopName)).map((section, index) =>
            section.heading ? (
              <PolicySection key={index} number={String(++number)} title={section.heading}>
                <RichText paragraphs={section.paragraphs} />
              </PolicySection>
            ) : (
              <div key={index} className="space-y-2 text-sm sm:text-[15px] leading-relaxed">
                <RichText paragraphs={section.paragraphs} />
              </div>
            ),
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {policy === 'refund' && (
        <>
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B3B2B] uppercase tracking-wider">
                  <FileCheck2 className="w-4 h-4" />
                  Consumer Policy
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mt-1">
                  Refund, Return & Cancellation Policy
                </h3>
              </div>
              <span className="text-xs font-medium text-[#141715]/60">
                Effective: {effectiveDate}
              </span>
            </div>
            <p className="text-sm text-[#141715]/75 leading-relaxed">
              {shopName} crafts and bottles concentrated alcohol-free attars and perfume oils in small batches. Because fragrance oils are personal care items, this policy establishes fair, transparent rules aligned with the Consumer Protection (E-Commerce) Rules, 2020.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="bg-[#F9F6F0] border border-[#141715]/10 rounded-lg px-3.5 py-2.5">
                <div className="text-xs text-[#141715]/60">Damage / Wrong Item</div>
                <div className="text-sm font-semibold text-[#141715]">Report within 48 Hours</div>
              </div>
              <div className="bg-[#F9F6F0] border border-[#141715]/10 rounded-lg px-3.5 py-2.5">
                <div className="text-xs text-[#141715]/60">Pre-Dispatch Cancel</div>
                <div className="text-sm font-semibold text-[#141715]">100% Full Refund</div>
              </div>
              <div className="bg-[#F9F6F0] border border-[#141715]/10 rounded-lg px-3.5 py-2.5">
                <div className="text-xs text-[#141715]/60">Bank Settlement</div>
                <div className="text-sm font-semibold text-[#141715]">5–7 Business Days</div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <PolicySection number="1" title="Hygiene & Non-Returnable Items">
              <p>
                Attars, oudhs, and botanical perfume oils are intimate personal care products applied directly to skin and garments. To guarantee every customer receives an untouched, uncontaminated batch, <strong>opened, tested, or used flacons—and products whose tamper seal or outer wrapping has been broken—cannot be returned or exchanged</strong> for change of mind or subjective scent preference.
              </p>
              <p>
                Because single-origin botanical oils mature naturally, subtle variations in oil hue, viscosity, or aroma warmth between batches are normal signs of authentic craftsmanship and are not treated as product defects.
              </p>
            </PolicySection>

            <PolicySection number="2" title="Order Cancellations (Before Dispatch)">
              <p>
                You may request cancellation of an order at any time <strong>before its status moves to Shipped / Dispatched</strong> (normally within 12–24 hours of order placement). To cancel, contact {renderSupportChannel()} with your <strong>Order ID (AHP-...)</strong> and registered <strong>10-digit mobile number</strong>.
              </p>
              <p>
                Approved pre-dispatch cancellations receive a <strong>100% refund</strong> to the original payment source. Once a parcel has been handed over to the courier partner, cancellations cannot be accepted and delivery/claim rules below apply.
              </p>
            </PolicySection>

            <PolicySection number="3" title="Damaged, Leaking, Missing, or Wrong Items">
              <p>
                We take utmost care in leak-sealing and cushioning glass flacons. If your shipment arrives physically broken, leaking significantly, missing an ordered item, or containing an incorrect fragrance/volume, please raise a claim within <strong>48 hours of courier delivery</strong>.
              </p>
              <p>To verify transit claims fairly, please provide:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Your <strong>Order ID</strong> and registered <strong>10-digit mobile number</strong>.</li>
                <li>Clear photographs of the shipping label, outer box, and damaged or incorrect flacon.</li>
                <li>A continuous, unedited <strong>360-degree unboxing video</strong> starting from the sealed shipping label clearly showing the defect or shortage upon opening.</li>
              </ul>
              <p>
                Upon verification by our fulfillment team (typically within 24–48 business hours), we will issue either a <strong>free replacement shipment</strong> at zero additional delivery cost or a <strong>full refund</strong> for the affected item(s).
              </p>
            </PolicySection>

            <PolicySection number="4" title="Approved Unopened Returns">
              <p>
                Return of an unopened, unused item in original intact condition (unbroken seal, undamaged presentation box) may be approved at our discretion within <strong>7 days of delivery</strong>. Do not ship parcels back without prior written authorization.
              </p>
              <p>
                Once approved, return dispatch instructions and our verification address ({address}) will be provided. Items returned without authorization or received with broken seals are ineligible for refund.
              </p>
            </PolicySection>

            <PolicySection number="5" title="Refund Method & Settlement Timelines">
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Razorpay (Cards, Netbanking, Wallets & Gateway UPI):</strong> Approved refunds are initiated within <strong>2 business days</strong> strictly to your original payment instrument. Issuing banks and card networks normally reflect the credit within <strong>5–7 business days</strong>.
                </li>
                <li>
                  <strong>UPI Direct Payments:</strong> Approved refunds for orders verified via direct UPI QR transfer are settled back to the originating verified UPI ID or bank account within <strong>3–5 business days</strong> after confirmation.
                </li>
                <li>
                  <strong>Failed or Duplicate Debits:</strong> If money was debited during an incomplete or timed-out payment session without order confirmation, your bank or payment gateway automatically reverses uncaptured funds within <strong>5–7 business days</strong>. If unreversed after 7 business days, share your UTR / Transaction Reference ID with us for priority reconciliation.
                </li>
              </ul>
            </PolicySection>

            <PolicySection number="6" title="Return to Origin (RTO) & Failed Delivery">
              <p>
                If a shipment is returned to us as undeliverable due to an incomplete/incorrect shipping address, unreachable mobile number, or repeated refusal to accept delivery after courier attempts, re-dispatch requires payment of actual forward/return courier charges, or a refund may be processed after deducting actual two-way shipping expenses incurred.
              </p>
            </PolicySection>
          </div>
        </>
      )}

      {policy === 'shipping' && (
        <>
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B3B2B] uppercase tracking-wider">
                  <Truck className="w-4 h-4" />
                  Fulfillment & Delivery
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mt-1">
                  Shipping & Delivery Policy
                </h3>
              </div>
              <span className="text-xs font-medium text-[#141715]/60">
                Effective: {effectiveDate}
              </span>
            </div>
            <p className="text-sm text-[#141715]/75 leading-relaxed">
              Every flacon is hand-checked, tape-sealed around the neck, and wrapped in shock-absorbent cushioning before dispatch across India.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="bg-[#F9F6F0] border border-[#141715]/10 rounded-lg px-3.5 py-2.5">
                <div className="text-xs text-[#141715]/60">Processing Time</div>
                <div className="text-sm font-semibold text-[#141715]">1–2 Business Days</div>
              </div>
              <div className="bg-[#F9F6F0] border border-[#141715]/10 rounded-lg px-3.5 py-2.5">
                <div className="text-xs text-[#141715]/60">Within {storeState}</div>
                <div className="text-sm font-semibold text-[#141715]">{sameStateDays} Business Days</div>
              </div>
              <div className="bg-[#F9F6F0] border border-[#141715]/10 rounded-lg px-3.5 py-2.5">
                <div className="text-xs text-[#141715]/60">Rest of India</div>
                <div className="text-sm font-semibold text-[#141715]">{otherStateDays} Business Days</div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <PolicySection number="1" title="Order Processing & Dispatch">
              <p>
                Orders are processed and dispatched within <strong>1–2 business days</strong> (Monday–Saturday, excluding public holidays in {storeState}) after payment verification
                {settings.codEnabled ? ' or confirmation for Cash on Delivery orders' : ''}. During peak festive periods or limited harvest drops, dispatch may take up to 3 business days.
              </p>
            </PolicySection>

            <PolicySection number="2" title="Serviceable Coverage & Transit Timelines">
              <p>
                We ship across serviceable Indian pin codes through trusted surface and air logistics partners. Estimated delivery windows after dispatch are <strong>{sameStateDays} business days</strong> inside {storeState} and <strong>{otherStateDays} business days</strong> for other states across India. Remote areas, North-East states, and island regions may require an additional 2–3 business days.
              </p>
              <p>
                Delivery timelines shown at checkout are good-faith estimates and not guaranteed arrival dates; weather events, regional restrictions, or courier routing delays may occasionally extend transit.
              </p>
            </PolicySection>

            <PolicySection number="3" title="Shipping Fees">
              <p>
                {settings.freeDeliveryThreshold > 0
                  ? `Standard pan-India shipping is ₹${settings.standardDeliveryCharge} per order, with complimentary shipping automatically applied on orders of ₹${settings.freeDeliveryThreshold.toLocaleString('en-IN')} and above.`
                  : `Standard pan-India shipping is ₹${settings.standardDeliveryCharge} per order.`}
                {' '}Exact delivery charges and order totals are calculated and displayed transparently before you confirm payment.
              </p>
            </PolicySection>

            <PolicySection number="4" title="Order Tracking & Delivery Attempts">
              <p>
                Monitor live fulfillment status (<em>Pending → Confirmed → Processing → Shipped → Delivered</em>) anytime using <strong>Track Order</strong> with your Order ID and 10-digit mobile number. Where available, courier tracking references are shared upon dispatch.
              </p>
              <p>
                Couriers typically make up to 2–3 delivery attempts. Please ensure an accurate street address, working mobile number, and PIN code are entered at checkout.
              </p>
            </PolicySection>

            <PolicySection number="5" title="Damaged or Tampered Parcels at Handover">
              <p>
                If an outer parcel appears torn, crushed, tampered with, or visibly soaked in oil upon delivery, please decline acceptance or capture clear photos/video immediately and notify {renderSupportChannel()} within <strong>48 hours</strong> so our team can assist promptly.
              </p>
            </PolicySection>
          </div>
        </>
      )}

      {policy === 'privacy' && (
        <>
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B3B2B] uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  Data Protection (DPDP Act, 2023)
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mt-1">
                  Privacy Policy
                </h3>
              </div>
              <span className="text-xs font-medium text-[#141715]/60">
                Effective: {effectiveDate}
              </span>
            </div>
            <p className="text-sm text-[#141715]/75 leading-relaxed">
              {shopName} respects your privacy and processes personal information strictly in line with the Information Technology Act, 2000 and India’s Digital Personal Data Protection Act, 2023 (DPDP Act).
            </p>
          </div>

          <div className="space-y-4">
            <PolicySection number="1" title="Information We Collect">
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Order & Delivery Details:</strong> Full name, 10-digit mobile number, shipping street address, city, state, PIN code, and optional delivery notes submitted at guest checkout.
                </li>
                <li>
                  <strong>Payment Verification References:</strong> Payment gateway order/transaction IDs, payment status, and customer-submitted UTR references for UPI Direct orders.
                </li>
                <li>
                  <strong>Voluntary Communications:</strong> Email address if you subscribe to Private Reserve Batch Alerts, plus product reviews or questions you submit on the storefront.
                </li>
                <li>
                  <strong>Essential Technical Data:</strong> Local browser storage for your shopping bag and essential server logs/rate-limiting metadata used strictly to prevent fraud and keep the website reliable.
                </li>
              </ul>
            </PolicySection>

            <PolicySection number="2" title="Payment Security (PCI-DSS & Encrypted Checkout)">
              <p>
                Online card, netbanking, wallet, and gateway UPI payments are processed directly through <strong>Razorpay</strong> over SSL/TLS-encrypted connections. {shopName} <strong>never receives, views, or stores</strong> your debit/credit card numbers, CVV, OTPs, or UPI/bank PINs.
              </p>
            </PolicySection>

            <PolicySection number="3" title="How We Use & Share Your Information">
              <p>Your personal data is used strictly to:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Verify payments, bottle, pack, and deliver your orders across India.</li>
                <li>Enable order status tracking, handle cancellations/refund claims, and provide support.</li>
                <li>Meet mandatory GST, invoicing, accounting, and legal compliance obligations.</li>
                <li>Send harvest or batch release notifications when you explicitly opt in.</li>
              </ul>
              <p>
                <strong>We never sell, rent, or trade customer data</strong> to third-party brokers or advertisers. Necessary fulfillment details (recipient name, address, mobile number) are shared solely with logistics partners and payment processors required to complete your order.
              </p>
            </PolicySection>

            <PolicySection number="4" title="Data Retention & Safeguards">
              <p>
                Order records and financial transaction references are retained only for as long as needed for customer support, warranty/claim verification, and statutory Indian tax and commercial recordkeeping requirements, protected via role-restricted access controls and encrypted transport.
              </p>
            </PolicySection>

            <PolicySection number="5" title="Your Rights & Data Requests">
              <p>
                Under the DPDP Act, 2023, you have the right to request access to, correction of, or deletion of your personal contact details (subject to statutory legal retention obligations), and to withdraw consent from batch alert emails at any time. To submit a privacy request, contact {renderSupportChannel('our Privacy & Support team')} or write to {address}.
              </p>
            </PolicySection>
          </div>
        </>
      )}

      {policy === 'terms' && (
        <>
          <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B3B2B] uppercase tracking-wider">
                  <Scale className="w-4 h-4" />
                  E-Commerce Terms & Disclosures
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] mt-1">
                  Terms & Conditions
                </h3>
              </div>
              <span className="text-xs font-medium text-[#141715]/60">
                Effective: {effectiveDate}
              </span>
            </div>
            <p className="text-sm text-[#141715]/75 leading-relaxed">
              These Terms & Conditions govern your access to and purchases from {shopName}. By placing an order, you agree to these terms along with our Shipping, Refund & Cancellation, and Privacy Policies.
            </p>
          </div>

          <div className="space-y-4">
            <PolicySection number="1" title="Eligibility & Customer Obligations">
              <p>
                Purchases may be made by individuals 18 years of age or older (or under legal guardian supervision). You agree to provide true, accurate, and complete recipient, phone, and shipping details so orders can be verified and delivered without error.
              </p>
            </PolicySection>

            <PolicySection number="2" title="Product Authenticity, Natural Variations & Safe Use">
              <p>
                Our attars and perfume oils are formulated for <strong>external fragrance use only</strong>. While alcohol-free and crafted with fine botanical and aromatic ingredients, natural essential oils and resins may cause sensitivity in rare individuals. We recommend a small wrist patch test prior to regular wear. Keep away from eyes, broken skin, open flames, and out of reach of young children.
              </p>
              <p>
                Natural harvests vary slightly across seasons; minor differences in color tone or scent evolution over time are inherent to genuine artisanal oils.
              </p>
            </PolicySection>

            <PolicySection number="3" title="Pricing, Server Verification & Order Acceptance">
              <p>
                All listed prices are in <strong>Indian Rupees (INR)</strong> and inclusive of applicable taxes unless noted otherwise. Final product availability, delivery fee, and payable order total are verified authoritatively on our server when you place your order.
              </p>
              <p>
                We reserve the right to decline, cancel, and refund any order affected by stock exhaustion, technical/typographical pricing error, unverified payment, or suspected fraudulent activity.
              </p>
            </PolicySection>

            <PolicySection number="4" title="Intellectual Property">
              <p>
                All store branding, product photography, fragrance descriptions, guide articles, and interface assets displayed on this storefront belong to {shopName} and are protected by applicable intellectual property laws. Automated scraping or commercial reproduction without written authorization is prohibited.
              </p>
            </PolicySection>

            <PolicySection number="5" title="Limitation of Liability & Force Majeure">
              <p>
                To the maximum extent permitted by applicable Indian law, {shopName} shall not be liable for indirect, incidental, or consequential losses, or fulfillment delays caused by circumstances beyond reasonable control (including courier network disruptions, severe weather, strikes, or regulatory orders). Our total aggregate liability regarding any order shall not exceed the actual amount paid for that order.
              </p>
            </PolicySection>

            <PolicySection number="6" title="Governing Law & Jurisdiction">
              <p>
                These Terms & Conditions and any transactions concluded on this storefront are governed by the laws of <strong>India</strong>. Subject to mandatory consumer forum rights under the Consumer Protection Act, 2019, courts in <strong>{storeState}, India</strong> shall have exclusive jurisdiction over disputes.
              </p>
            </PolicySection>

            <PolicySection number="7" title="Merchant Information & Grievance Redressal">
              <p>
                In compliance with the Consumer Protection (E-Commerce) Rules, 2020, merchant details and grievance escalation are maintained below. Customer complaints are acknowledged within <strong>48 hours</strong> and resolved within <strong>15–30 days</strong> of receipt.
              </p>
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mt-2">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#0B3B2B] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#141715]">{shopName}</div>
                    <div className="text-[#141715]/75">{address}</div>
                    <div className="text-xs text-[#141715]/60 mt-0.5">Hours: {businessHours}</div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#0B3B2B] shrink-0" />
                      <a
                        href={`mailto:${email}`}
                        className="text-[#0B3B2B] underline underline-offset-2 break-all"
                      >
                        {email}
                      </a>
                    </div>
                  )}
                  {phoneDisplay && (
                    <div className="flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-[#0B3B2B] shrink-0" />
                      {whatsappDigits ? (
                        <a
                          href={`https://wa.me/${whatsappDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0B3B2B] underline underline-offset-2"
                        >
                          {phoneDisplay}
                        </a>
                      ) : (
                        <span className="text-[#141715]/80">{phoneDisplay}</span>
                      )}
                    </div>
                  )}
                  {!email && !phoneDisplay && (
                    <div className="text-[#141715]/75">
                      Support & Grievance Desk: Available via the storefront Track Order & Attar Concierge channels.
                    </div>
                  )}
                </div>
              </div>
            </PolicySection>
          </div>
        </>
      )}
    </>
  );
}

export function PolicyModal({ policy, settings, content, onSelectPolicy, onClose }: PolicyModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);
  const shopName = settings.shopName?.trim() || 'Al-Hafiz Perfume';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 sm:rounded-2xl max-w-3xl w-full h-full sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-medium text-[#7A5A1A]">{shopName} · Legal & Policies</p>
            <h2
              id="policy-modal-title"
              className="font-display text-2xl font-semibold text-[#141715]"
            >
              Store Policies
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policies"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#141715]/75 hover:bg-[#141715]/5 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-[#FFFFFF] border-b border-[#141715]/8 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {POLICY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectPolicy(tab.id)}
              className={`min-h-[44px] px-4 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                policy === tab.id
                  ? 'bg-[#0B3B2B] text-[#F9F6F0]'
                  : 'bg-[#F1ECE1] text-[#141715]/80 hover:text-[#141715]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 text-[#141715]/85">
          <PolicyBody policy={policy} settings={settings} content={content} />
        </div>
      </div>
    </div>
  );
}

/** Turns the rendered standard wording into the "## Heading" text the Website Editor uses. */
export function policyElementToText(root: Element, shopName: string): string {
  const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();
  const blocks: string[] = [];
  const walk = (el: Element) => {
    if (el.tagName === 'UL' || el.tagName === 'OL') {
      blocks.push(Array.from(el.children, (li) => `- ${clean(li.textContent)}`).join('\n'));
    } else if (el.tagName === 'P' || !el.querySelector('div, p, ul, ol')) {
      const text = clean(el.textContent);
      if (text) blocks.push(text);
    } else {
      Array.from(el.children).forEach(walk);
    }
  };

  const card = root.firstElementChild;
  card?.querySelectorAll(':scope > p').forEach(walk);
  const facts = Array.from(
    card?.querySelectorAll(':scope > .grid > div') ?? [],
    (fact) => `- ${Array.from(fact.children, (part) => clean(part.textContent)).join(': ')}`,
  );
  if (facts.length > 0) blocks.push(facts.join('\n'));

  root.querySelectorAll('section').forEach((section) => {
    blocks.push(`## ${clean(section.querySelector('h4')?.textContent).replace(/^\d+\.\s*/, '')}`);
    Array.from(section.querySelector(':scope > div')?.children ?? []).forEach(walk);
  });

  const text = blocks.join('\n\n');
  return shopName ? text.replaceAll(shopName, '{shop}') : text;
}
