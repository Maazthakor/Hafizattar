import { useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../lib/useFocusTrap';

interface EnquiryModalProps {
  onClose: () => void;
}

const KINDS = [
  { value: 'wholesale', label: 'Wholesale, to stock in my shop or brand' },
  { value: 'gifting', label: 'Gifting, for an event, wedding or corporate order' },
  { value: 'general', label: 'A general question' },
] as const;

type EnquiryKind = (typeof KINDS)[number]['value'];

const FIELD_CLASS =
  'w-full rounded-lg border border-[#141715]/15 bg-white px-3 py-2 text-sm text-[#141715] focus:outline-none focus:border-[#0B3B2B]';
const LABEL_CLASS = 'block text-xs font-semibold text-[#141715]/75 mb-1';

/** Wholesale, gifting and general enquiries. The shop replies on WhatsApp from the Customer Requests tab. */
export function EnquiryModal({ onClose }: EnquiryModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, true, onClose);

  const [kind, setKind] = useState<EnquiryKind>('wholesale');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [message, setMessage] = useState('');
  // Hidden from people. Simple bots fill every field, and the server drops anything sent with this filled in.
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (name.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (digits.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please tell us a little about what you need (at least 10 characters).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, name, phone: digits, city, message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Unable to send your enquiry right now. Please try again.');
        return;
      }
      setThanks(data.message || 'Thank you. We have your enquiry and will get back to you on WhatsApp.');
    } catch {
      setError('Unable to send your enquiry right now. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/55 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="enquiry-title"
        onClick={(event) => event.stopPropagation()}
        className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#F9F6F0] p-6 shadow-xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-full p-1.5 hover:bg-black/5"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 id="enquiry-title" className="font-display text-2xl font-semibold text-[#141715] pr-10">
          Wholesale &amp; Gifting Enquiries
        </h2>

        {thanks ? (
          <div className="mt-6 space-y-4">
            <p role="status" className="text-sm text-[#0B3B2B]">
              {thanks}
            </p>
            <button type="button" onClick={onClose} className="btn-primary">
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <p className="text-sm text-[#141715]/75">
              Tell us what you need and we will reply on WhatsApp. Gift sets and bulk orders are quoted by hand.
            </p>

            <fieldset className="space-y-2">
              <legend className={LABEL_CLASS}>What is this about?</legend>
              {KINDS.map((option) => (
                <label key={option.value} className="flex items-start gap-2 text-sm text-[#141715]">
                  <input
                    type="radio"
                    name="enquiry-kind"
                    value={option.value}
                    checked={kind === option.value}
                    onChange={() => setKind(option.value)}
                    className="mt-1"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS} htmlFor="enquiry-name">
                  Your name
                </label>
                <input
                  id="enquiry-name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  autoComplete="name"
                  required
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="enquiry-phone">
                  WhatsApp number
                </label>
                <input
                  id="enquiry-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  maxLength={18}
                  autoComplete="tel"
                  required
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="enquiry-city">
                City (optional)
              </label>
              <input
                id="enquiry-city"
                type="text"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                maxLength={60}
                autoComplete="address-level2"
                className={FIELD_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="enquiry-message">
                What do you need?
              </label>
              <textarea
                id="enquiry-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={1000}
                rows={4}
                required
                placeholder="For example: 10 bottles of 12ml oud for my shop in Surat, or 25 gift sets for a wedding in March."
                className={FIELD_CLASS}
              />
            </div>

            <div className="hidden" aria-hidden="true">
              <label>
                Website
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </label>
            </div>

            {error && (
              <p role="alert" className="text-xs text-[#991B1B]">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
              {busy ? 'Sending…' : 'Send enquiry'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
