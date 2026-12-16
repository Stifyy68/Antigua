// Sunete generate cu WebAudio (fără fișiere). Browserul permite sunet doar după
// un gest al utilizatorului (click / tastă): intro-ul are un ecran de start care îl oferă.
const KEY = "stifyy_sfx_v1";
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

if (typeof window !== "undefined") {
  const unlock = () => { getCtx(); };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

export function isSfxOn(): boolean {
  try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
}
export function setSfxOn(v: boolean) {
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
}
/** true dacă browserul lasă deja sunetul să pornească (fără gest) */
export function audioReady(): boolean {
  const c = getCtx();
  return !!c && c.state === "running";
}
export function unlockAudio() { getCtx(); }

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function running(): AudioContext | null {
  if (!isSfxOn()) return null;
  const c = getCtx();
  return c && c.state === "running" ? c : null;
}

function noise(c: AudioContext) {
  if (!noiseBuf) {
    const n = Math.floor(c.sampleRate * 0.5);
    noiseBuf = c.createBuffer(1, n, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number) {
  const c = running();
  if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + 0.03);
}

// rafală de zgomot filtrată: baza sunetului de tastă / click
function burst(freq: number, q: number, dur: number, vol: number, when = 0, freqTo?: number) {
  const c = running();
  if (!c) return;
  const t = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start(t, Math.random() * 0.2, dur + 0.05);
}

export const sfx = {
  /** tastă mecanică (litere) */
  tick() { burst(rand(2000, 3000), 1.3, 0.035, 0.16); tone(rand(140, 190), 0.05, "sine", 0.07); },
  /** punct de parolă, mai moale */
  dot() { burst(rand(3200, 4200), 2, 0.025, 0.09); tone(rand(220, 260), 0.04, "sine", 0.04); },
  /** Enter / confirmare tastă mare */
  enter() { burst(1500, 1, 0.06, 0.2); tone(100, 0.11, "sine", 0.12); tone(60, 0.14, "sine", 0.08, 0.01); },
  /** hover pe folder; tonul urcă cu indexul */
  blip(i = 0) { tone(480 + i * 48, 0.09, "sine", 0.05); tone((480 + i * 48) * 2, 0.05, "triangle", 0.02); },
  whoosh() { burst(300, 0.7, 0.5, 0.12, 0, 4200); },
  click() { burst(1000, 0.9, 0.05, 0.2); tone(90, 0.13, "sine", 0.14); },
  boot() { burst(150, 0.8, 0.7, 0.1, 0, 2200); tone(110, 0.6, "sawtooth", 0.025, 0, 440); },
  grant() {
    [523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.22, "triangle", 0.06, i * 0.085); tone(f * 2, 0.16, "sine", 0.02, i * 0.085); });
    burst(5000, 2, 0.4, 0.04, 0.3);
  },
  confirm() { tone(660, 0.1, "triangle", 0.06); tone(990, 0.16, "triangle", 0.06, 0.09); },
  error() { tone(200, 0.18, "sawtooth", 0.05, 0, 110); },
  /** ambient pentru fluxul de cod: bâzâit jos + beep-uri rare. Returnează funcția de oprire. */
  stream() {
    const c = running();
    if (!c) return () => {};
    const o = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    o.type = "sawtooth"; o.frequency.value = 55;
    lp.type = "lowpass"; lp.frequency.value = 220;
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.03, c.currentTime + 0.3);
    o.connect(lp); lp.connect(g); g.connect(c.destination);
    o.start();
    const iv = window.setInterval(() => {
      if (Math.random() < 0.55) tone(rand(1600, 4200), 0.018, "square", 0.012);
    }, 65);
    return () => {
      window.clearInterval(iv);
      try {
        g.gain.cancelScheduledValues(c.currentTime);
        g.gain.setValueAtTime(g.gain.value, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25);
        o.stop(c.currentTime + 0.3);
      } catch {}
    };
  },
};
