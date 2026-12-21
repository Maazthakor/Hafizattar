import { motion, useReducedMotion } from 'motion/react';

interface BokehOrb {
  id: string;
  size: number;
  left: string;
  top: string;
  color: string;
  blur: number;
  driftX: number;
  driftY: number;
  scaleRange: [number, number, number];
  opacityRange: [number, number, number];
  duration: number;
  delay: number;
}

interface LightMote {
  id: string;
  size: number;
  left: string;
  top: string;
  color: string;
  driftX: number;
  driftY: number;
  opacityRange: [number, number, number];
  duration: number;
  delay: number;
}

const BOKEH_ORBS: BokehOrb[] = [
  {
    id: 'orb-gold-1',
    size: 260,
    left: '-4%',
    top: '-18%',
    color: 'radial-gradient(circle, rgba(212,175,99,0.22) 0%, rgba(212,175,99,0.06) 52%, transparent 75%)',
    blur: 28,
    driftX: 28,
    driftY: 18,
    scaleRange: [1, 1.12, 1],
    opacityRange: [0.55, 0.9, 0.55],
    duration: 18,
    delay: 0,
  },
  {
    id: 'orb-emerald-1',
    size: 320,
    left: '26%',
    top: '38%',
    color: 'radial-gradient(circle, rgba(24,104,76,0.26) 0%, rgba(11,59,43,0.1) 55%, transparent 78%)',
    blur: 36,
    driftX: -24,
    driftY: -22,
    scaleRange: [0.95, 1.1, 0.95],
    opacityRange: [0.5, 0.85, 0.5],
    duration: 22,
    delay: 1.5,
  },
  {
    id: 'orb-gold-2',
    size: 190,
    left: '44%',
    top: '-10%',
    color: 'radial-gradient(circle, rgba(235,204,132,0.18) 0%, rgba(212,175,99,0.04) 55%, transparent 76%)',
    blur: 24,
    driftX: -18,
    driftY: 26,
    scaleRange: [1, 1.15, 1],
    opacityRange: [0.4, 0.75, 0.4],
    duration: 16,
    delay: 2.8,
  },
  {
    id: 'orb-amber-2',
    size: 150,
    left: '12%',
    top: '68%',
    color: 'radial-gradient(circle, rgba(212,175,99,0.2) 0%, rgba(182,141,64,0.05) 55%, transparent 78%)',
    blur: 20,
    driftX: 22,
    driftY: -20,
    scaleRange: [0.92, 1.08, 0.92],
    opacityRange: [0.35, 0.7, 0.35],
    duration: 19,
    delay: 0.9,
  },
];

const LIGHT_MOTES: LightMote[] = [
  {
    id: 'mote-1',
    size: 4,
    left: '8%',
    top: '28%',
    color: '#F2D58F',
    driftX: 12,
    driftY: -34,
    opacityRange: [0, 0.65, 0],
    duration: 9,
    delay: 0.2,
  },
  {
    id: 'mote-2',
    size: 3,
    left: '19%',
    top: '62%',
    color: '#D4AF63',
    driftX: -10,
    driftY: -28,
    opacityRange: [0, 0.55, 0],
    duration: 11,
    delay: 1.6,
  },
  {
    id: 'mote-3',
    size: 5,
    left: '31%',
    top: '20%',
    color: '#F5DFAA',
    driftX: 14,
    driftY: -26,
    opacityRange: [0, 0.5, 0],
    duration: 12.5,
    delay: 3.1,
  },
  {
    id: 'mote-4',
    size: 3,
    left: '41%',
    top: '74%',
    color: '#D4AF63',
    driftX: -12,
    driftY: -38,
    opacityRange: [0, 0.6, 0],
    duration: 10.5,
    delay: 0.8,
  },
  {
    id: 'mote-5',
    size: 4,
    left: '49%',
    top: '44%',
    color: '#E8C97A',
    driftX: 8,
    driftY: -30,
    opacityRange: [0, 0.5, 0],
    duration: 13,
    delay: 2.2,
  },
  {
    id: 'mote-6',
    size: 3,
    left: '15%',
    top: '84%',
    color: '#F2D58F',
    driftX: 16,
    driftY: -40,
    opacityRange: [0, 0.45, 0],
    duration: 14,
    delay: 4.0,
  },
  {
    id: 'mote-7',
    size: 4,
    left: '36%',
    top: '52%',
    color: '#D4AF63',
    driftX: -14,
    driftY: -28,
    opacityRange: [0, 0.55, 0],
    duration: 10,
    delay: 2.7,
  },
  {
    id: 'mote-8',
    size: 3,
    left: '6%',
    top: '48%',
    color: '#F5DFAA',
    driftX: 10,
    driftY: -22,
    opacityRange: [0, 0.48, 0],
    duration: 11.5,
    delay: 5.1,
  },
];

export function HeroAmbientBokeh() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Slow drifting bokeh light orbs */}
      {BOKEH_ORBS.map((orb) => (
        <motion.div
          key={orb.id}
          style={{
            width: orb.size,
            height: orb.size,
            left: orb.left,
            top: orb.top,
            background: orb.color,
            filter: `blur(${orb.blur}px)`,
          }}
          className="absolute rounded-full will-change-transform"
          initial={{ x: 0, y: 0, scale: orb.scaleRange[0], opacity: orb.opacityRange[0] }}
          animate={
            prefersReducedMotion
              ? { opacity: orb.opacityRange[0] }
              : {
                  x: [0, orb.driftX, 0],
                  y: [0, orb.driftY, 0],
                  scale: orb.scaleRange,
                  opacity: orb.opacityRange,
                }
          }
          transition={
            prefersReducedMotion
              ? undefined
              : {
                  duration: orb.duration,
                  delay: orb.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
          }
        />
      ))}

      {/* Delicate floating gold light motes */}
      {LIGHT_MOTES.map((mote) => (
        <motion.span
          key={mote.id}
          style={{
            width: mote.size,
            height: mote.size,
            left: mote.left,
            top: mote.top,
            backgroundColor: mote.color,
            boxShadow: `0 0 ${mote.size * 3}px ${mote.color}`,
          }}
          className="absolute rounded-full will-change-transform"
          initial={{ x: 0, y: 0, opacity: prefersReducedMotion ? 0.25 : 0 }}
          animate={
            prefersReducedMotion
              ? { opacity: 0.25 }
              : {
                  x: [0, mote.driftX, 0],
                  y: [0, mote.driftY, mote.driftY * 1.4],
                  opacity: mote.opacityRange,
                }
          }
          transition={
            prefersReducedMotion
              ? undefined
              : {
                  duration: mote.duration,
                  delay: mote.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
          }
        />
      ))}
    </div>
  );
}
