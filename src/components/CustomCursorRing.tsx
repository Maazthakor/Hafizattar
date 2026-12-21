import { useEffect, useRef } from 'react';

const CLICKABLE_SELECTOR =
  'a, button, select, summary, [role="button"], [role="tab"], [data-bag-target="true"], label[for], input[type="checkbox"], input[type="radio"]';
const TEXT_INPUT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';

/**
 * Luxury fine-pointer ring that smoothly tracks cursor movement and highlights
 * clickable controls across the storefront without replacing the native cursor.
 */
export function CustomCursorRing() {
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const isFinePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!isFinePointer || prefersReducedMotion) return;

    const ringEl = ringRef.current;
    const dotEl = dotRef.current;
    if (!ringEl || !dotEl) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let ringX = targetX;
    let ringY = targetY;
    let dotX = targetX;
    let dotY = targetY;
    let visible = false;
    let hoveringClickable = false;
    let hoveringText = false;
    let pressing = false;
    let rafId = 0;

    const getColors = () => {
      const isBurnish = document.documentElement.dataset.accent === 'burnish';
      return {
        ring: isBurnish ? '#C99838' : '#D4AF63',
        fill: isBurnish ? 'rgba(228, 185, 94, 0.16)' : 'rgba(212, 175, 99, 0.14)',
        glow: isBurnish ? 'rgba(228, 185, 94, 0.45)' : 'rgba(212, 175, 99, 0.38)',
        dot: isBurnish ? '#7A5416' : '#0B3B2B',
      };
    };

    const renderFrame = () => {
      ringX += (targetX - ringX) * 0.18;
      ringY += (targetY - ringY) * 0.18;
      dotX += (targetX - dotX) * 0.5;
      dotY += (targetY - dotY) * 0.5;

      const { ring, fill, glow, dot } = getColors();

      const ringScale = pressing ? 0.82 : hoveringClickable ? 1.62 : 1;
      const ringOpacity = !visible || hoveringText ? 0 : hoveringClickable ? 0.95 : 0.7;

      ringEl.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${ringScale})`;
      ringEl.style.opacity = String(ringOpacity);
      ringEl.style.borderColor = ring;
      ringEl.style.backgroundColor = hoveringClickable ? fill : 'transparent';
      ringEl.style.boxShadow = hoveringClickable
        ? `0 0 18px ${glow}, inset 0 0 10px ${fill}`
        : `0 0 8px ${glow}`;

      const dotScale = pressing ? 1.35 : hoveringClickable ? 0.6 : 1;
      const dotOpacity = !visible || hoveringText ? 0 : 0.85;
      dotEl.style.transform = `translate3d(${dotX.toFixed(1)}px, ${dotY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${dotScale})`;
      dotEl.style.opacity = String(dotOpacity);
      dotEl.style.backgroundColor = dot;
      dotEl.style.borderColor = ring;

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const updateHoverState = (target: EventTarget | null) => {
      if (!(target instanceof Element)) {
        hoveringClickable = false;
        hoveringText = false;
        return;
      }
      hoveringText = Boolean(target.closest(TEXT_INPUT_SELECTOR));
      hoveringClickable = !hoveringText && Boolean(target.closest(CLICKABLE_SELECTOR));
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        ringX = targetX;
        ringY = targetY;
        dotX = targetX;
        dotY = targetY;
        visible = true;
      }
      updateHoverState(e.target);
    };

    const handleDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pressing = true;
      updateHoverState(e.target);
    };

    const handleUp = () => {
      pressing = false;
    };

    const handleLeave = () => {
      visible = false;
      hoveringClickable = false;
      hoveringText = false;
      pressing = false;
    };

    const handleScroll = () => {
      if (!visible) return;
      const el = document.elementFromPoint(targetX, targetY);
      updateHoverState(el);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerdown', handleDown, { passive: true });
    window.addEventListener('pointerup', handleUp, { passive: true });
    document.addEventListener('mouseleave', handleLeave);
    window.addEventListener('blur', handleLeave);
    window.addEventListener('scroll', handleScroll, { passive: true });

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointerup', handleUp);
      document.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('blur', handleLeave);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9997] h-8 w-8 rounded-full border-[1.5px] opacity-0 transition-[background-color,box-shadow,opacity] duration-150 will-change-transform hidden sm:block"
      />
      <div
        ref={dotRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9997] h-1.5 w-1.5 rounded-full border opacity-0 transition-opacity duration-150 will-change-transform hidden sm:block"
      />
    </>
  );
}
