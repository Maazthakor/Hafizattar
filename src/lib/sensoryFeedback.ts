export const SENSORY_STORAGE_KEY = 'al_hafiz_sensory_feedback_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isSensoryFeedbackEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SENSORY_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setSensoryFeedbackEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SENSORY_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore private browsing quota errors
  }
}

/**
 * Plays a gentle crystal oud-flacon glass chime (Web Audio API) and triggers
 * a subtle tactile double-tap vibration on supported mobile devices.
 */
export function playFlaconAddFeedback(force = false): void {
  if (typeof window === 'undefined') return;
  if (!force && !isSensoryFeedbackEnabled()) return;

  // Subtle haptic vibration on supported devices
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([12, 20, 8]);
    }
  } catch {
    // ignore vibration errors
  }

  // Synthesized gentle crystal flacon chime
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.075, now + 0.01);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    master.connect(ctx.destination);

    // Primary crystal glass ping (D6)
    const primary = ctx.createOscillator();
    primary.type = 'sine';
    primary.frequency.setValueAtTime(1174.66, now);
    primary.frequency.exponentialRampToValueAtTime(1168, now + 0.42);
    primary.connect(master);
    primary.start(now);
    primary.stop(now + 0.5);

    // Soft glass harmonic shimmer (A6)
    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.4, now);
    harmonicGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    harmonicGain.connect(master);

    const harmonic = ctx.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(1760, now);
    harmonic.connect(harmonicGain);
    harmonic.start(now);
    harmonic.stop(now + 0.32);

    // Gentle warm flacon body resonance (D5)
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.32, now + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    bodyGain.connect(master);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(587.33, now + 0.008);
    body.connect(bodyGain);
    body.start(now + 0.008);
    body.stop(now + 0.42);
  } catch {
    // ignore autoplay / audio errors gracefully
  }
}
