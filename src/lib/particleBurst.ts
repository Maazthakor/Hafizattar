/**
 * Emits a delicate luxury gold-and-emerald particle burst from the clicked
 * scent category badge or tile using the Web Animations API.
 * Respects `prefers-reduced-motion` and cleans up DOM nodes automatically.
 */
export function triggerParticleBurst(
  sourceEl?: HTMLElement | null,
  origin?: { clientX: number; clientY: number },
): void {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof Element.prototype.animate !== 'function'
  ) {
    return;
  }

  const prefersReducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (prefersReducedMotion) return;

  let centerX = origin?.clientX ?? 0;
  let centerY = origin?.clientY ?? 0;

  // Fall back to element center for keyboard clicks (clientX/Y = 0)
  if ((centerX === 0 && centerY === 0) && sourceEl) {
    const rect = sourceEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    centerX = rect.left + rect.width / 2;
    centerY = rect.top + rect.height / 2;
  }

  if (centerX === 0 && centerY === 0) return;

  const isBurnish = document.documentElement.dataset.accent === 'burnish';
  const palette = isBurnish
    ? ['#E4B95E', '#F5DFA4', '#C99838', '#7A5416']
    : ['#D4AF63', '#F5DFAA', '#B68D40', '#0B3B2B'];

  const particleCount = 12;

  for (let i = 0; i < particleCount; i++) {
    const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.35;
    const distance = 28 + Math.random() * 32;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance - (6 + Math.random() * 10);
    const size = i % 3 === 0 ? 6 : 4;
    const color = palette[i % palette.length];
    const isDiamond = i % 2 === 0;
    const duration = 420 + Math.random() * 180;

    const particle = document.createElement('span');
    particle.setAttribute('aria-hidden', 'true');
    Object.assign(particle.style, {
      position: 'fixed',
      left: `${centerX - size / 2}px`,
      top: `${centerY - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: isDiamond ? '1px' : '9999px',
      backgroundColor: color,
      boxShadow: `0 0 ${size * 2}px ${color}`,
      pointerEvents: 'none',
      zIndex: '9999',
      willChange: 'transform, opacity',
    });

    document.body.appendChild(particle);

    const startRotate = isDiamond ? 45 : 0;
    const endRotate = isDiamond ? 45 + (Math.random() > 0.5 ? 90 : -90) : 0;

    const anim = particle.animate(
      [
        {
          transform: `translate3d(0, 0, 0) rotate(${startRotate}deg) scale(0.45)`,
          opacity: 0.95,
          offset: 0,
        },
        {
          transform: `translate3d(${(tx * 0.55).toFixed(1)}px, ${(ty * 0.55).toFixed(1)}px, 0) rotate(${((startRotate + endRotate) / 2).toFixed(0)}deg) scale(1.05)`,
          opacity: 0.9,
          offset: 0.35,
        },
        {
          transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${endRotate}deg) scale(0.15)`,
          opacity: 0,
          offset: 1,
        },
      ],
      {
        duration,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'forwards',
      },
    );

    const cleanup = () => particle.remove();
    anim.addEventListener('finish', cleanup, { once: true });
    anim.addEventListener('cancel', cleanup, { once: true });
    window.setTimeout(cleanup, duration + 80);
  }
}
