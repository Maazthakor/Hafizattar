import { useEffect } from 'react';

/**
 * Renders a delicate expanding gold pointer ring and tiny center dot
 * wherever the user clicks or taps on the storefront.
 */
export function ClickRippleLayer() {
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof document === 'undefined' ||
      typeof Element.prototype.animate !== 'function'
    ) {
      return;
    }

    const handlePointerDown = (e: PointerEvent) => {
      // Skip right-clicks / secondary buttons
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const prefersReducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      if (prefersReducedMotion) return;

      const x = e.clientX;
      const y = e.clientY;
      if (x <= 0 && y <= 0) return;

      const isBurnish = document.documentElement.dataset.accent === 'burnish';
      const ringColor = isBurnish ? '#C99838' : '#D4AF63';
      const dotColor = isBurnish ? '#7A5416' : '#0B3B2B';

      // Expanding outer circle ring
      const ringSize = 46;
      const ring = document.createElement('span');
      ring.setAttribute('aria-hidden', 'true');
      Object.assign(ring.style, {
        position: 'fixed',
        left: `${x - ringSize / 2}px`,
        top: `${y - ringSize / 2}px`,
        width: `${ringSize}px`,
        height: `${ringSize}px`,
        borderRadius: '9999px',
        border: `1.5px solid ${ringColor}`,
        boxShadow: `0 0 12px ${ringColor}66`,
        pointerEvents: 'none',
        zIndex: '9998',
        willChange: 'transform, opacity',
      });

      // Crisp inner pointer dot
      const dotSize = 8;
      const dot = document.createElement('span');
      dot.setAttribute('aria-hidden', 'true');
      Object.assign(dot.style, {
        position: 'fixed',
        left: `${x - dotSize / 2}px`,
        top: `${y - dotSize / 2}px`,
        width: `${dotSize}px`,
        height: `${dotSize}px`,
        borderRadius: '9999px',
        backgroundColor: dotColor,
        border: `1.5px solid ${ringColor}`,
        pointerEvents: 'none',
        zIndex: '9998',
        willChange: 'transform, opacity',
      });

      document.body.appendChild(ring);
      document.body.appendChild(dot);

      const ringAnim = ring.animate(
        [
          { transform: 'scale(0.18)', opacity: 0.9 },
          { transform: 'scale(0.75)', opacity: 0.55, offset: 0.5 },
          { transform: 'scale(1.18)', opacity: 0 },
        ],
        {
          duration: 460,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'forwards',
        },
      );

      const dotAnim = dot.animate(
        [
          { transform: 'scale(1)', opacity: 0.9 },
          { transform: 'scale(0.35)', opacity: 0 },
        ],
        {
          duration: 280,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      );

      const cleanRing = () => ring.remove();
      const cleanDot = () => dot.remove();
      ringAnim.addEventListener('finish', cleanRing, { once: true });
      ringAnim.addEventListener('cancel', cleanRing, { once: true });
      dotAnim.addEventListener('finish', cleanDot, { once: true });
      dotAnim.addEventListener('cancel', cleanDot, { once: true });
      window.setTimeout(cleanRing, 540);
      window.setTimeout(cleanDot, 360);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return null;
}
