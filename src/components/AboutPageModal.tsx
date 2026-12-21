import { useRef } from 'react';
import { Clock, Mail, MapPin, MessageCircle, X } from 'lucide-react';
import { useFocusTrap } from '../lib/useFocusTrap';
import type { ShopSettingsDTO } from '../types/store';

interface AboutPageModalProps {
  settings: ShopSettingsDTO;
  onClose: () => void;
  onShopNow: () => void;
}

export function AboutPageModal({ settings, onClose, onShopNow }: AboutPageModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);

  const shopName = settings.shopName || 'Al-Hafiz Perfume';
  const title = settings.aboutTitle?.trim() || `About ${shopName}`;
  const location = settings.aboutLocation?.trim() || settings.address?.trim() || '';
  const body = settings.aboutBody?.trim() || '';
  const photoUrl = settings.aboutImageUrl?.trim() || '';
  const email = settings.supportEmail?.trim() || '';
  const hours = settings.businessHours?.trim() || '';
  const whatsappClean = (settings.whatsappNumber || '').replace(/\D/g, '');

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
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
            <p className="text-xs font-medium text-[#7A5A1A]">{shopName}</p>
            <h2
              id="about-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] leading-tight"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about page"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#141715]/75 hover:bg-[#141715]/5 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-6 text-base text-[#141715]/85 leading-relaxed">
          {photoUrl && (
            <div className="rounded-xl overflow-hidden border border-[#141715]/10 bg-[#F1ECE1] aspect-[16/9]">
              <img
                src={photoUrl}
                alt={`${shopName} store`}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {body ? (
            <div className="space-y-4">
              {body
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
            </div>
          ) : (
            <div className="space-y-3">
              <p>
                {shopName} offers small-batch, alcohol-free artisanal attars and pure aged oud oils in travel-friendly and everyday crystal flacon sizes across India.
              </p>
              <p className="text-[#141715]/75">
                Every bottle is hand-filled, leak-sealed, and dispatched from {settings.storeState?.trim() || 'Gujarat'} with one-minute guest checkout and transparent order tracking.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#141715]/10">
            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#0B3B2B] shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-[#141715]">Location</p>
                <p className="text-[#141715]/75 mt-0.5">
                  {location || `${settings.storeState?.trim() || 'Gujarat'}, India`}
                </p>
              </div>
            </div>

            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#0B3B2B] shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-[#141715]">Working Hours</p>
                <p className="text-[#141715]/75 mt-0.5">
                  {hours || 'Monday – Saturday, 10:00 AM – 7:00 PM IST'}
                </p>
              </div>
            </div>

            {email && (
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 flex items-start gap-3">
                <Mail className="w-5 h-5 text-[#0B3B2B] shrink-0 mt-0.5" />
                <div className="text-sm min-w-0">
                  <p className="font-semibold text-[#141715]">Email</p>
                  <a
                    href={`mailto:${email}`}
                    className="text-[#0B3B2B] underline underline-offset-2 break-all"
                  >
                    {email}
                  </a>
                </div>
              </div>
            )}

            {whatsappClean && (
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 flex items-start gap-3">
                <MessageCircle className="w-5 h-5 text-[#0B3B2B] shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-[#141715]">WhatsApp</p>
                  <a
                    href={`https://wa.me/${whatsappClean}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0B3B2B] underline underline-offset-2"
                  >
                    +{whatsappClean}
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button type="button" onClick={onShopNow} className="btn-primary">
              Shop Attars
            </button>
            <button type="button" onClick={onClose} className="btn-secondary">
              Back to Store
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
