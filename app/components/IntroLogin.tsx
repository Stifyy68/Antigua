"use client";

import React, { useEffect, useRef, useState } from "react";
import { sfx } from "./sfx";

type IntroLoginProps = {
  username?: string;     // ex: "Stifyy Wade"
  showOnce?: boolean;    // dacă vrei doar la prima vizită; noi îl lăsăm pe false (mereu)
  onFinish?: () => void; // când se termină sau e skip
  forcePlay?: boolean;   // forțează să ruleze (debug ?intro=1)
  storageKey?: string;   // cheie localStorage dacă folosești showOnce
};

type Phase = "idle" | "typingUser" | "typingPass" | "connecting" | "verifying" | "granted" | "done";

export default function IntroLogin({
  username = "Stifyy Wade",
  showOnce = false, // rulează la fiecare refresh
  onFinish,
  forcePlay = false,
  storageKey = "stifyy_intro_seen_v2",
}: IntroLoginProps) {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [typedUser, setTypedUser] = useState("");
  const [passLen, setPassLen] = useState(0);
  const [status, setStatus] = useState<"" | "Connecting…" | "Verifying…" | "Access Granted">("");
  const [caretInUser, setCaretInUser] = useState(true);
  const [leaving, setLeaving] = useState(false);

  const timers = useRef<number[]>([]);
  const reduceMotion =
    typeof window !== "undefined" &&
    "matchMedia" in window &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clearAll = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  const skip = () => {
    clearAll();
    setPhase("done");
    if (showOnce) {
      try { localStorage.setItem(storageKey, "1"); } catch {}
    }
    setActive(false);
    onFinish?.();
  };

  useEffect(() => {
    // Rulează mereu (sau o singură dată dacă setezi showOnce=true)
    if (forcePlay) {
      setActive(true);
    } else if (showOnce) {
      try {
        const seen = localStorage.getItem(storageKey) === "1";
        if (seen) { onFinish?.(); return; }
      } catch {}
      setActive(true);
    } else {
      setActive(true);
    }

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "s" || k === "enter" || k === "escape") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) return;

    // Reset sigur
    setTypedUser("");
    setPassLen(0);
    setStatus("");

    if (reduceMotion) {
      setTypedUser(username);
      setPassLen(10);
      setStatus("Access Granted");
      const id = window.setTimeout(() => skip(), 300);
      timers.current.push(id as unknown as number);
      return;
    }

    // Config: mai lent + ~2s extra în total
    const userMin = 85, userMax = 130; // ms per caracter din username (mai lent)
    const passMin = 55,  passMax = 80;  // ms per bullet din parolă (mai lent)
    const passTotal = 15;               // bullets parolă (ușor mai multe)
    const connectingDelay = 400;        // ms
    const verifyingDelay  = 1000;       // ms (prelungit)
    const grantedHold     = 650;        // ms (pauză finală)

    setPhase("typingUser");
    setCaretInUser(true);

    const chars = Array.from(username ?? "");
    let i = 0;

    const typeUser = () => {
      if (i < chars.length) {
        const delay = userMin + Math.random() * (userMax - userMin);
        const id = window.setTimeout(() => {
          const ch = chars[i] ?? "";           // niciodată "undefined"
          setTypedUser((prev) => prev + ch);
          sfx.tick();
          i++;
          typeUser();
        }, delay);
        timers.current.push(id as unknown as number);
      } else {
        // Trecere la parolă
        setPhase("typingPass");
        setCaretInUser(false);

        let p = 0;
        const typePass = () => {
          if (p < passTotal) {
            const delay = passMin + Math.random() * (passMax - passMin);
            const id = window.setTimeout(() => {
              setPassLen((len) => len + 1);
              sfx.dot();
              p++;
              typePass();
            }, delay);
            timers.current.push(id as unknown as number);
          } else {
            // Stări intermediare
            sfx.enter(); setPhase("connecting"); setStatus("Connecting…");
            const idA = window.setTimeout(() => {
              sfx.blip(3); setPhase("verifying"); setStatus("Verifying…");
              const idB = window.setTimeout(() => {
                setPhase("granted"); setStatus("Access Granted"); sfx.grant();
                const idC = window.setTimeout(() => {
                  setLeaving(true);
                  const idD = window.setTimeout(() => {
                    setPhase("done");
                    if (showOnce) { try { localStorage.setItem(storageKey, "1"); } catch {} }
                    setActive(false);
                    onFinish?.();
                  }, 450);
                  timers.current.push(idD as unknown as number);
                }, grantedHold);
                timers.current.push(idC as unknown as number);
              }, verifyingDelay);
              timers.current.push(idB as unknown as number);
            }, connectingDelay);
            timers.current.push(idA as unknown as number);
          }
        };
        typePass();
      }
    };

    typeUser();
    return clearAll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, username]);

  if (!active) return null;

  const lvl = phase === "connecting" ? 1 : phase === "verifying" ? 2 : phase === "granted" ? 3 : 0;
  const busy = lvl === 1 || lvl === 2;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auto Login Cinematic"
      onClick={skip}
      style={styles.backdrop}
      className={`il-root ${leaving ? "leaving" : ""}`}
    >
      <style>{css}</style>

      <div className="il-aurora" />
      <div className="il-grid" />
      <div className="il-vignette" />

      <div className="il-hud il-hud-l mono">
        <span className="il-dot" />
        <span>Init boot</span>
        <span className="il-sep">/</span>
        <span className="il-dim">build 1.0.3 · europe-west4</span>
      </div>
      <div className="il-hud il-hud-r mono">
        <kbd>S</kbd><span className="il-dim">skip</span>
      </div>

      <div className={`il-stack ${lvl === 3 ? "granted" : ""}`}>
        {/* Logo + wordmark */}
        <div className="il-logo-wrap">
          <div className={`il-ring ${busy ? "spin" : ""}`} />
          <div className="il-logo">¥</div>
        </div>
        <div className="il-word">STIFYY <b>TRADING</b></div>
        <div className="il-tag mono">Core Node · secure session</div>

        {/* Card */}
        <div className="il-card">
          <div className="il-field">
            <label className="il-lbl mono">Utilizator</label>
            <div className="il-input">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden><circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              <span className="mono il-text">{typedUser}</span>
              {caretInUser && <span className="caret" />}
            </div>
          </div>

          <div className="il-field">
            <label className="il-lbl mono">Parolă</label>
            <div className="il-input">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden><rect x="5" y="10" width="14" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.8"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              <span className="mono il-text il-dots">{passLen > 0 ? "•".repeat(passLen) : ""}</span>
              {!caretInUser && <span className="caret" />}
            </div>
          </div>

          <button type="button" className="btn-sheen il-btn" tabIndex={-1}>
            {busy ? "Se conectează…" : lvl === 3 ? "Conectat" : "Log In"}
          </button>

          <div className="il-lvl" aria-hidden>
            <span className={lvl >= 1 ? "on" : ""} />
            <span className={lvl >= 2 ? "on" : ""} />
            <span className={lvl >= 3 ? "on" : ""} />
          </div>
          <div aria-live="polite" className={`status mono ${phase === "granted" ? "granted" : ""}`}>
            {status || "\u00A0"}
          </div>

          {phase === "granted" && (
            <div className="scanline">
              <div className="il-check">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </div>
              <div className="il-granted-txt">Access Granted</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "#03060e",
    zIndex: 9999,
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
    overflow: "hidden",
  },
};

const css = `
.il-root {
  --em: #34e0a1; --cy: #38bdf8; --ind: #818cf8; --ink: #e8f1ff; --mut: #8ea3bf;
  color: var(--ink);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  transition: opacity .45s ease, transform .45s ease, filter .45s ease;
}
.il-root.leaving { opacity: 0; transform: scale(1.04); filter: blur(8px); }
.il-root * { box-sizing: border-box; }
.mono { font-family: ui-monospace, "JetBrains Mono", SFMono-Regular, Menlo, Consolas, monospace; }
.il-dim { color: var(--mut); }

.il-aurora { position: absolute; inset: -20%; pointer-events: none;
  background:
    radial-gradient(40% 40% at 20% 25%, rgba(129,140,248,.30), transparent 70%),
    radial-gradient(40% 40% at 80% 20%, rgba(52,224,161,.20), transparent 70%),
    radial-gradient(45% 45% at 70% 85%, rgba(56,189,248,.24), transparent 70%);
  filter: blur(30px); animation: ilFloat 14s ease-in-out infinite alternate; }
@keyframes ilFloat { to { transform: translate3d(-3%, 3%, 0) scale(1.06); } }
.il-grid { position: absolute; inset: 0; pointer-events: none;
  background-image: linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(60% 55% at 50% 50%, #000 10%, transparent 75%); -webkit-mask-image: radial-gradient(60% 55% at 50% 50%, #000 10%, transparent 75%); }
.il-vignette { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(120% 90% at 50% 50%, transparent 50%, rgba(0,0,0,.6)); }

.il-hud { position: fixed; top: 18px; z-index: 5; display: flex; align-items: center; gap: 8px; font-size: 11.5px; letter-spacing: .14em; text-transform: uppercase; pointer-events: none; user-select: none; }
.il-hud-l { left: 22px; } .il-hud-r { right: 22px; }
.il-sep { opacity: .35; }
.il-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--em); box-shadow: 0 0 10px var(--em); animation: ilBlink 1.6s ease-in-out infinite; }
@keyframes ilBlink { 50% { opacity: .3; } }
kbd { font: inherit; border: 1px solid rgba(255,255,255,.2); border-bottom-width: 2px; border-radius: 6px; padding: 2px 7px; background: rgba(255,255,255,.05); color: var(--ink); }

.il-stack { position: relative; z-index: 2; width: min(440px, 92vw); display: flex; flex-direction: column; align-items: center; animation: ilRise .7s cubic-bezier(.2,.9,.3,1) both; }
@keyframes ilRise { from { opacity: 0; transform: translateY(18px) scale(.98); } to { opacity: 1; transform: none; } }

.il-logo-wrap { position: relative; width: 84px; height: 84px; display: grid; place-items: center; margin-bottom: 14px; }
.il-logo { width: 62px; height: 62px; border-radius: 20px; display: grid; place-items: center; font-weight: 900; font-size: 28px; color: #02150e;
  background: linear-gradient(145deg, #6dffc6, var(--em) 55%, #1fb583);
  box-shadow: 0 14px 40px rgba(52,224,161,.35), inset 0 1px 0 rgba(255,255,255,.55); }
.il-ring { position: absolute; inset: 0; border-radius: 28px; border: 1.5px solid transparent;
  background: conic-gradient(from 0deg, rgba(52,224,161,0), rgba(52,224,161,.9), rgba(56,189,248,.9), rgba(129,140,248,0)) border-box;
  -webkit-mask: linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; opacity: .5; }
.il-ring.spin { opacity: 1; animation: ilSpin 1.1s linear infinite; }
@keyframes ilSpin { to { transform: rotate(360deg); } }

.il-word { font-weight: 300; font-size: 30px; letter-spacing: .32em; padding-left: .32em; }
.il-word b { font-weight: 800; background: linear-gradient(90deg, var(--em), var(--cy)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.il-tag { margin: 8px 0 26px; font-size: 11px; letter-spacing: .24em; text-transform: uppercase; color: var(--mut); }

.il-card { position: relative; width: 100%; padding: 22px; border-radius: 20px; overflow: hidden;
  background: rgba(10,16,32,.62); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1px solid rgba(255,255,255,.10);
  box-shadow: 0 40px 90px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.08); transition: border-color .4s, box-shadow .4s; }
.il-stack.granted .il-card { border-color: rgba(52,224,161,.65); box-shadow: 0 40px 90px rgba(0,0,0,.55), 0 0 80px rgba(52,224,161,.25), inset 0 1px 0 rgba(255,255,255,.08); }
.il-field + .il-field { margin-top: 14px; }
.il-lbl { display: block; font-size: 10.5px; letter-spacing: .2em; text-transform: uppercase; color: var(--mut); margin-bottom: 8px; }
.il-input { height: 48px; display: flex; align-items: center; gap: 11px; padding: 0 14px; border-radius: 12px; color: var(--mut);
  background: rgba(0,0,0,.32); border: 1px solid rgba(255,255,255,.09); overflow: hidden; }
.il-text { color: var(--ink); font-size: 15px; letter-spacing: .03em; }
.il-dots { letter-spacing: .22em; }
.caret { width: 9px; height: 19px; border-radius: 2px; background: linear-gradient(180deg, var(--em), var(--cy)); box-shadow: 0 0 10px rgba(52,224,161,.7); animation: caretBlink .6s step-end infinite; }
@keyframes caretBlink { 50% { opacity: 0; } }

.il-btn { margin-top: 20px; width: 100%; height: 50px; border: 0; border-radius: 12px; cursor: pointer; position: relative; overflow: hidden;
  font-weight: 700; font-size: 14px; letter-spacing: .06em; color: #031510;
  background: linear-gradient(135deg, var(--em), var(--cy) 70%, var(--ind)); box-shadow: 0 12px 34px rgba(56,189,248,.25); }
.btn-sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,.5) 50%, transparent 70%); transform: translateX(-120%); animation: ilSheen 2.6s ease-in-out infinite; }
@keyframes ilSheen { 60%,100% { transform: translateX(120%); } }

.il-lvl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 18px; }
.il-lvl span { height: 3px; border-radius: 3px; background: rgba(255,255,255,.09); transition: background .3s, box-shadow .3s; }
.il-lvl span.on { background: linear-gradient(90deg, var(--em), var(--cy)); box-shadow: 0 0 10px rgba(52,224,161,.6); }
.status { margin-top: 10px; min-height: 18px; font-size: 12px; letter-spacing: .08em; color: var(--mut); user-select: none; }
.status.granted { color: var(--em); text-shadow: 0 0 12px rgba(52,224,161,.5); }

.scanline { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
  background: rgba(4,12,20,.86); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); animation: ilGrant .4s ease-out both; }
.scanline::after { content: ""; position: absolute; left: 0; right: 0; height: 90px; top: -90px; background: linear-gradient(to bottom, transparent, rgba(52,224,161,.22), transparent); animation: ilScan 1s ease-in-out .1s both; }
@keyframes ilScan { to { top: 100%; } }
@keyframes ilGrant { from { opacity: 0; transform: scale(.98); } to { opacity: 1; transform: none; } }
.il-check { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; color: var(--em); border: 2px solid var(--em); box-shadow: 0 0 36px rgba(52,224,161,.45), inset 0 0 20px rgba(52,224,161,.2); animation: ilPop .5s cubic-bezier(.2,1.4,.4,1) both; }
@keyframes ilPop { from { transform: scale(.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.il-granted-txt { font-weight: 800; font-size: 14px; letter-spacing: .34em; padding-left: .34em; text-transform: uppercase; color: #dffff2; text-shadow: 0 0 16px rgba(52,224,161,.6); }

@media (max-width: 480px) { .il-word { font-size: 22px; } }
@media (prefers-reduced-motion: reduce) { .il-root *, .il-root *::before, .il-root *::after { animation: none !important; transition: none !important; } }
`;
