import { useState, type FormEvent } from 'react';
import { Bell } from 'lucide-react';

interface BackInStockFormProps {
  variantId: number;
  productName: string;
  sizeLabel: string;
}

const FIELD_CLASS =
  'w-full rounded-lg border border-[#141715]/15 bg-white px-3 py-2 text-sm text-[#141715] focus:outline-none focus:border-[#0B3B2B]';

/**
 * Lets a shopper ask to be told when a sold-out size is back. The shop sends the WhatsApp message itself
 * from the Customer Requests tab; nothing is sent automatically.
 */
export function BackInStockForm({ variantId, productName, sizeLabel }: BackInStockFormProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setMessage('Please enter a valid 10-digit mobile number.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/stock-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId, customerName: name, customerPhone: digits }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || 'Unable to save your request right now. Please try again.');
        return;
      }
      setSaved(true);
      setMessage(data.message || 'Thank you. We will message you on WhatsApp when this size is back.');
    } catch {
      setMessage('Unable to save your request right now. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (saved) {
    return (
      <p role="status" className="mt-4 text-sm text-[#0B3B2B]">
        {message}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0B3B2B] underline underline-offset-4"
      >
        <Bell className="w-4 h-4" />
        <span>Tell me when {sizeLabel} is back</span>
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-[#141715]/10 bg-[#F9F6F0] p-4">
      <p className="text-sm text-[#141715]">
        We will message you on WhatsApp when the {sizeLabel} of {productName} is back in stock.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          aria-label="Your name (optional)"
          placeholder="Your name (optional)"
          autoComplete="name"
          className={FIELD_CLASS}
        />
        <input
          type="tel"
          inputMode="numeric"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          maxLength={18}
          aria-label="WhatsApp number"
          placeholder="WhatsApp number"
          autoComplete="tel"
          required
          className={FIELD_CLASS}
        />
      </div>
      {message && (
        <p role="alert" className="text-xs text-[#991B1B]">
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">
          {busy ? 'Saving…' : 'Notify me'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs underline underline-offset-2">
          Cancel
        </button>
      </div>
    </form>
  );
}
