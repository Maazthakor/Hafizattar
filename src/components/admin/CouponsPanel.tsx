import { useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../../lib/session';
import { formatINR } from '../../lib/imageUtils';

/** A discount code as the server sends it to the shopkeeper area. */
export interface AdminCouponDTO {
  id: number;
  code: string;
  description: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  usageLimit: number | null;
  /** The last day the code works, as an India date (YYYY-MM-DD), or '' for no expiry. */
  expiresOn: string;
  onePerPhone: boolean;
  firstOrderOnly: boolean;
  isActive: boolean;
  summary: string;
  /** Orders that used the code and were not cancelled. */
  uses: number;
  discountGiven: number;
  createdAt: string;
}

interface CouponFormState {
  code: string;
  description: string;
  discountType: 'percent' | 'flat';
  discountValue: string;
  minOrderAmount: string;
  maxDiscount: string;
  usageLimit: string;
  expiresOn: string;
  onePerPhone: boolean;
  firstOrderOnly: boolean;
  isActive: boolean;
}

const EMPTY_FORM: CouponFormState = {
  code: '',
  description: '',
  discountType: 'percent',
  discountValue: '10',
  minOrderAmount: '0',
  maxDiscount: '0',
  usageLimit: '',
  expiresOn: '',
  onePerPhone: false,
  firstOrderOnly: false,
  isActive: true,
};

/** Today's date in India as YYYY-MM-DD. India is UTC+5:30 all year, so a fixed offset is exact. */
function todayInIndia(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

function formatExpiry(expiresOn: string): string {
  if (!expiresOn) return 'No expiry';
  const date = new Date(`${expiresOn}T12:00:00+05:30`);
  return `Expires ${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

function couponStatus(coupon: AdminCouponDTO): { label: string; tone: 'live' | 'off' | 'over' } {
  if (!coupon.isActive) return { label: 'Switched off', tone: 'off' };
  if (coupon.expiresOn && coupon.expiresOn < todayInIndia()) return { label: 'Expired', tone: 'over' };
  if (coupon.usageLimit !== null && coupon.uses >= coupon.usageLimit) return { label: 'Fully used', tone: 'over' };
  return { label: 'Live', tone: 'live' };
}

const STATUS_CLASSES: Record<'live' | 'off' | 'over', string> = {
  live: 'bg-[#0B3B2B]/10 text-[#0B3B2B]',
  off: 'bg-[#141715]/10 text-[#141715]/70',
  over: 'bg-[#991B1B]/10 text-[#991B1B]',
};

const INPUT_CLASS =
  'w-full rounded-lg border border-[#141715]/15 bg-white px-3 py-2 text-sm text-[#141715] focus:outline-none focus:border-[#0B3B2B]';
const LABEL_CLASS = 'block text-xs font-semibold text-[#141715]/75 mb-1';

export function CouponsPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const [coupons, setCoupons] = useState<AdminCouponDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCoupons = async () => {
    try {
      const res = await authFetch('/api/admin/coupons');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(data.error || 'Could not load discount codes.');
        return;
      }
      setCoupons(Array.isArray(data.coupons) ? (data.coupons as AdminCouponDTO[]) : []);
      setLoadError('');
    } catch {
      setLoadError('Could not load discount codes. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCoupons();
  }, []);

  const setField = <K extends keyof CouponFormState>(key: K, value: CouponFormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFormError('');
  };

  const startEdit = (coupon: AdminCouponDTO) => {
    setEditingId(coupon.id);
    setFormError('');
    setForm({
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      minOrderAmount: String(coupon.minOrderAmount),
      maxDiscount: String(coupon.maxDiscount),
      usageLimit: coupon.usageLimit === null ? '' : String(coupon.usageLimit),
      expiresOn: coupon.expiresOn,
      onePerPhone: coupon.onePerPhone,
      firstOrderOnly: coupon.firstOrderOnly,
      isActive: coupon.isActive,
    });
  };

  const submitForm = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const res = await authFetch(editingId ? `/api/admin/coupons/${editingId}` : '/api/admin/coupons', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({
          code: form.code,
          description: form.description,
          discountType: form.discountType,
          discountValue: form.discountValue,
          minOrderAmount: form.minOrderAmount.trim() || '0',
          maxDiscount: form.maxDiscount.trim() || '0',
          usageLimit: form.usageLimit.trim() || null,
          expiresOn: form.expiresOn,
          onePerPhone: form.onePerPhone,
          firstOrderOnly: form.firstOrderOnly,
          isActive: form.isActive,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Could not save this discount code.');
        return;
      }
      onNotify(editingId ? 'Discount code updated.' : 'Discount code added.');
      resetForm();
      await loadCoupons();
    } catch {
      setFormError('Could not save this discount code. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: AdminCouponDTO) => {
    try {
      const res = await authFetch(`/api/admin/coupons/${coupon.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          code: coupon.code,
          description: coupon.description,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          minOrderAmount: coupon.minOrderAmount,
          maxDiscount: coupon.maxDiscount,
          usageLimit: coupon.usageLimit,
          expiresOn: coupon.expiresOn,
          onePerPhone: coupon.onePerPhone,
          firstOrderOnly: coupon.firstOrderOnly,
          isActive: !coupon.isActive,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || 'Could not change this code.');
        return;
      }
      onNotify(coupon.isActive ? `${coupon.code} switched off.` : `${coupon.code} switched on.`);
      await loadCoupons();
    } catch {
      onNotify('Could not change this code. Check your connection and try again.');
    }
  };

  const deleteCoupon = async (coupon: AdminCouponDTO) => {
    if (!window.confirm(`Delete ${coupon.code}? Past orders keep the code and discount they used. This cannot be undone.`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/admin/coupons/${coupon.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || 'Could not delete this code.');
        return;
      }
      if (editingId === coupon.id) resetForm();
      onNotify(`${coupon.code} deleted.`);
      await loadCoupons();
    } catch {
      onNotify('Could not delete this code. Check your connection and try again.');
    }
  };

  const copyShareText = async (coupon: AdminCouponDTO) => {
    const text = `Use code ${coupon.code} at Al-Hafiz Perfume checkout: ${coupon.summary}.`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Share text copied. Paste it into WhatsApp.');
    } catch {
      onNotify('Could not copy automatically. Select the text and copy it.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#141715]">Discount Codes</h1>
        <p className="text-xs text-[#141715]/65 mt-1">
          Customers enter a code in their bag at checkout and see the saving before they pay. The server checks every
          code again when the order is placed, so a code that has expired or run out cannot be used.
        </p>
      </div>

      <form onSubmit={submitForm} className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{editingId ? 'Edit Discount Code' : 'Add a Discount Code'}</h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[#141715]/60 hover:text-[#141715] underline cursor-pointer"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-code">
              Code (letters and numbers)
            </label>
            <input
              id="coupon-code"
              className={`${INPUT_CLASS} uppercase tracking-wide`}
              value={form.code}
              maxLength={32}
              required
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setField('code', event.target.value.toUpperCase())}
              placeholder="EID10"
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-note">
              Note for yourself (optional)
            </label>
            <input
              id="coupon-note"
              className={INPUT_CLASS}
              value={form.description}
              maxLength={120}
              onChange={(event) => setField('description', event.target.value)}
              placeholder="Eid campaign, WhatsApp group, etc."
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-type">
              Discount type
            </label>
            <select
              id="coupon-type"
              className={INPUT_CLASS}
              value={form.discountType}
              onChange={(event) => setField('discountType', event.target.value === 'flat' ? 'flat' : 'percent')}
            >
              <option value="percent">Percent off</option>
              <option value="flat">Fixed rupees off</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-value">
              {form.discountType === 'percent' ? 'Percent (1 to 100)' : 'Rupees off'}
            </label>
            <input
              id="coupon-value"
              type="number"
              min={1}
              max={form.discountType === 'percent' ? 100 : 100000}
              step={1}
              className={INPUT_CLASS}
              value={form.discountValue}
              required
              onChange={(event) => setField('discountValue', event.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-min">
              Minimum order (₹, 0 = none)
            </label>
            <input
              id="coupon-min"
              type="number"
              min={0}
              step={1}
              className={INPUT_CLASS}
              value={form.minOrderAmount}
              onChange={(event) => setField('minOrderAmount', event.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-max">
              Largest discount (₹, 0 = no cap)
            </label>
            <input
              id="coupon-max"
              type="number"
              min={0}
              step={1}
              className={INPUT_CLASS}
              value={form.maxDiscount}
              onChange={(event) => setField('maxDiscount', event.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-limit">
              Total uses allowed (blank = unlimited)
            </label>
            <input
              id="coupon-limit"
              type="number"
              min={1}
              step={1}
              className={INPUT_CLASS}
              value={form.usageLimit}
              onChange={(event) => setField('usageLimit', event.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="coupon-expiry">
              Last day it works (blank = no expiry)
            </label>
            <input
              id="coupon-expiry"
              type="date"
              className={INPUT_CLASS}
              value={form.expiresOn}
              min={todayInIndia()}
              onChange={(event) => setField('expiresOn', event.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 text-sm text-[#141715]">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.onePerPhone}
              onChange={(event) => setField('onePerPhone', event.target.checked)}
            />
            One use per phone number
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.firstOrderOnly}
              onChange={(event) => setField('firstOrderOnly', event.target.checked)}
            />
            First order only (not for a phone number that has ordered before)
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setField('isActive', event.target.checked)}
            />
            Active (customers can use it now)
          </label>
        </div>

        {formError && (
          <p role="alert" className="text-xs text-[#991B1B]">
            {formError}
          </p>
        )}

        <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
          {saving ? 'Saving…' : editingId ? 'Update code' : 'Save code'}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[#141715]">Your codes</h2>
        {loading ? (
          <p className="text-xs text-[#141715]/60">Loading discount codes…</p>
        ) : loadError ? (
          <div className="flex items-center gap-3">
            <p className="text-xs text-[#991B1B]">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadCoupons();
              }}
              className="text-xs font-semibold underline underline-offset-2 text-[#0B3B2B]"
            >
              Try again
            </button>
          </div>
        ) : coupons.length === 0 ? (
          <p className="text-xs text-[#141715]/60">
            No discount codes yet. Add one above, then share it with customers on WhatsApp.
          </p>
        ) : (
          coupons.map((coupon) => {
            const status = couponStatus(coupon);
            return (
              <article key={coupon.id} className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-semibold tracking-wider text-[#141715]">{coupon.code}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_CLASSES[status.tone]}`}>
                        {status.label}
                      </span>
                    </div>
                    <p className="text-sm text-[#141715]/80 mt-1">{coupon.summary}</p>
                    {coupon.description && <p className="text-xs text-[#141715]/55 mt-0.5">{coupon.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(coupon)}
                      className="rounded-lg border border-[#141715]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#141715]/5"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleActive(coupon)}
                      className="rounded-lg border border-[#141715]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#141715]/5"
                    >
                      {coupon.isActive ? 'Switch off' : 'Switch on'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareText(coupon)}
                      className="rounded-lg border border-[#141715]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#141715]/5"
                    >
                      Copy share text
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCoupon(coupon)}
                      className="rounded-lg border border-[#991B1B]/30 px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#991B1B]/5"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#141715]/70 tabular-nums">
                  <span>
                    Used {coupon.uses} {coupon.uses === 1 ? 'time' : 'times'}
                    {coupon.usageLimit !== null ? ` of ${coupon.usageLimit}` : ''}
                  </span>
                  <span>{formatINR(coupon.discountGiven)} given in discounts</span>
                  <span>{formatExpiry(coupon.expiresOn)}</span>
                  {coupon.onePerPhone && <span>One use per phone</span>}
                  {coupon.firstOrderOnly && <span>First orders only</span>}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
