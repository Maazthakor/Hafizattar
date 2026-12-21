/**
 * Launches a lightweight emerald-and-gold flying dot from an "Add to Bag" button
 * along a smooth curved arc to the header Bag button (`[data-bag-target="true"]`).
 * Returns true if the flight animation started (so the caller can pulse the bag on arrival).
 */
export function triggerCartFlyAnimation(
  sourceEl?: HTMLElement | null,
  onArrive?: () => void,
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const prefersReducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (prefersReducedMotion) {
    return false;
  }

  if (sourceEl) {
    sourceEl.classList.remove('add-to-bag-pop');
    // Clean up any stale ripple/sheen elements from rapid consecutive clicks
    sourceEl
      .querySelectorAll('.add-to-bag-gold-ripple, .add-to-bag-gold-sheen')
      .forEach((node) => node.remove());

    // Force reflow so rapid consecutive clicks replay the scale pulse cleanly
    void sourceEl.offsetWidth;
    sourceEl.classList.add('add-to-bag-pop');

    const btnRect = sourceEl.getBoundingClientRect();
    if (btnRect.width > 0 && btnRect.height > 0) {
      const rippleDiameter = Math.max(btnRect.width, btnRect.height) * 2.2;
      const ripple = document.createElement('span');
      ripple.className = 'add-to-bag-gold-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.style.width = `${rippleDiameter}px`;
      ripple.style.height = `${rippleDiameter}px`;
      ripple.style.left = '50%';
      ripple.style.top = '50%';

      const sheen = document.createElement('span');
      sheen.className = 'add-to-bag-gold-sheen';
      sheen.setAttribute('aria-hidden', 'true');

      sourceEl.appendChild(ripple);
      sourceEl.appendChild(sheen);

      window.setTimeout(() => {
        ripple.remove();
        sheen.remove();
        sourceEl.classList.remove('add-to-bag-pop');
      }, 650);
    } else {
      window.setTimeout(() => {
        sourceEl.classList.remove('add-to-bag-pop');
      }, 480);
    }
  }

  const targetEl = document.querySelector<HTMLElement>('[data-bag-target="true"]');
  if (!sourceEl || !targetEl || typeof Element.prototype.animate !== 'function') {
    return false;
  }

  const startRect = sourceEl.getBoundingClientRect();
  const endRect = targetEl.getBoundingClientRect();
  if (
    startRect.width === 0 ||
    startRect.height === 0 ||
    endRect.width === 0 ||
    endRect.height === 0
  ) {
    return false;
  }

  const startX = startRect.left + startRect.width / 2;
  const startY = startRect.top + startRect.height / 2;
  const endX = endRect.left + endRect.width / 2;
  const endY = endRect.top + endRect.height / 2;

  const dx = endX - startX;
  const dy = endY - startY;
  const distance = Math.hypot(dx, dy);
  if (distance < 24) {
    return false;
  }

  // Quadratic Bezier control point lifted above the straight line for a graceful arc
  const arcLift = Math.min(140, Math.max(56, distance * 0.28));
  const controlX = startX + dx * 0.45;
  const controlY = Math.min(startY, endY) - arcLift;

  const dotSize = 14;
  const dot = document.createElement('span');
  dot.setAttribute('aria-hidden', 'true');
  Object.assign(dot.style, {
    position: 'fixed',
    left: `${startX - dotSize / 2}px`,
    top: `${startY - dotSize / 2}px`,
    width: `${dotSize}px`,
    height: `${dotSize}px`,
    borderRadius: '9999px',
    backgroundColor: '#0B3B2B',
    border: '2px solid #D4AF63',
    boxShadow: '0 0 0 3px rgba(212, 175, 99, 0.28), 0 8px 18px rgba(11, 59, 43, 0.35)',
    pointerEvents: 'none',
    zIndex: '9999',
    willChange: 'transform, opacity',
  });
  document.body.appendChild(dot);

  const steps = 8;
  const keyframes: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * startX + 2 * inv * t * controlX + t * t * endX;
    const y = inv * inv * startY + 2 * inv * t * controlY + t * t * endY;
    const scale = t < 0.25 ? 0.85 + t * 1.4 : Math.max(0.45, 1.2 - (t - 0.25) * 0.95);
    const opacity = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
    keyframes.push({
      transform: `translate3d(${(x - startX).toFixed(1)}px, ${(y - startY).toFixed(1)}px, 0) scale(${scale.toFixed(2)})`,
      opacity,
      offset: t,
    });
  }

  let finished = false;
  const finalize = () => {
    if (finished) return;
    finished = true;
    dot.remove();
    onArrive?.();
  };

  const animation = dot.animate(keyframes, {
    duration: 560,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    fill: 'forwards',
  });

  animation.addEventListener('finish', finalize, { once: true });
  animation.addEventListener('cancel', finalize, { once: true });
  window.setTimeout(finalize, 650);

  return true;
}
