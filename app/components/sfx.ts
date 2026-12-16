// Sunete scurte generate cu WebAudio (fără fișiere). Browserul permite sunet
// doar după un gest al utilizatorului (click / tastă), așa că înainte de asta e silențios.
const KEY = "stifyy_sfx_v1";
let ctx: AudioContext | null = null;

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
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

export function isSfxOn(): boolean {
  try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
}
export function setSfxOn(v: boolean) {
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number) {
  if (!isSfxOn()) return;
  const c = getCtx();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

export const sfx = {
  tick() { tone(1500 + Math.random() * 400, 0.035, "square", 0.025); },
  blip() { tone(620, 0.07, "sine", 0.05); },
  whoosh() { tone(180, 0.35, "sawtooth", 0.035, 0, 900); },
  click() { tone(240, 0.09, "square", 0.06); tone(120, 0.12, "sine", 0.08, 0.02); },
  grant() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, "triangle", 0.06, i * 0.09)); },
  confirm() { tone(660, 0.1, "triangle", 0.06); tone(990, 0.16, "triangle", 0.06, 0.09); },
  error() { tone(200, 0.18, "sawtooth", 0.05, 0, 110); },
};
