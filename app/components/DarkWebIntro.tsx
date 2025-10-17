"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

type Phase = "icon" | "code" | "login" | "grid" | "done";

export default function DarkWebIntro({
  showOnce = false,                 // rulează la fiecare refresh dacă rămâne false
  storageKey = "stifyy_darkweb_intro_seen_v3",
  onFinish,
  username = "D169cm",              // contul pentru login dark web (actualizat)
  // Timings
  iconDuration = 1600,              // ms: icon stage
  codeDuration = 3800,              // ms: durata pentru codul verde
  reduceMotionFastExit = 350,       // ms pentru prefers-reduced-motion
  // Banner “DARK WEB”
  darkBannerText = "DARK WEB",
  darkBannerHold = 1800,            // cât timp stă bannerul vizibil
}: {
  showOnce?: boolean;
  storageKey?: string;
  onFinish?: () => void;
  username?: string;
  iconDuration?: number;
  codeDuration?: number;
  reduceMotionFastExit?: number;
  darkBannerText?: string;
  darkBannerHold?: number;
}) {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("icon");

  // login typing
  const [typedUser, setTypedUser] = useState("");
  const [passLen, setPassLen] = useState(0);
  const [status, setStatus] = useState<"" | "Connecting…" | "Verifying…" | "Access Granted">("");
  const [caretInUser, setCaretInUser] = useState(true);

  // banner
  const [showBanner, setShowBanner] = useState(false);

  // grid states
  const gridRows = 3;
  const gridCols = 3;
  const totalTiles = gridRows * gridCols;

  // Un set fix de foldere (rând cu rând), cu “Stifyy Trading” ultimul (index 8)
  const folderNames = useMemo(
    () => [
      "Operatie crestere inaltime",
      "Implant Turcia par",
      "Black Market",
      "Dark M Pacanele",
      "Drugs for sale",
      "Topitorie",
      "Bani pierduti ruleta",
      "Alianta",
      "Stifyy Trading", // ultimul, ținta click-ului
    ],
    []
  );

  // scanning order (serpentină “pe rând”) care se termină pe indexul 8
  const scanOrder = useMemo(() => [0, 1, 2, 3, 4, 5, 6, 7, 8], []);

  const timers = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  const clearRaf = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  const reduceMotion =
    typeof window !== "undefined" &&
    "matchMedia" in window &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (showOnce) {
      try {
        const seen = localStorage.getItem(storageKey) === "1";
        if (seen) {
          onFinish?.();
          return;
        }
      } catch {}
    }
    setActive(true);

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "s" || k === "enter" || k === "escape") skipAll();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimers();
      clearRaf();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (showOnce) {
      try {
        localStorage.setItem(storageKey, "1");
      } catch {}
    }
    setActive(false);
    onFinish?.();
  };

  const skipAll = () => {
    clearTimers();
    clearRaf();
    setPhase("done");
    finish();
  };

  // Phase driver
  useEffect(() => {
    if (!active) return;

    if (reduceMotion) {
      // Path rapid pentru accesibilitate
      setPhase("login");
      const id = window.setTimeout(() => {
        setTypedUser(username);
        setPassLen(10);
        setStatus("Access Granted");
        const id2 = window.setTimeout(() => {
          setPhase("grid");
          const id3 = window.setTimeout(() => finish(), reduceMotionFastExit);
          timers.current.push(id3 as unknown as number);
        }, reduceMotionFastExit);
        timers.current.push(id2 as unknown as number);
      }, 50);
      timers.current.push(id as unknown as number);
      return;
    }

    // icon -> code -> login -> grid -> done
    setPhase("icon");

    // Banner “DARK WEB” în dreptul “click-ului” pe icon (≈ 70% din iconDuration)
    const tBannerShow = window.setTimeout(() => setShowBanner(true), Math.max(250, Math.floor(iconDuration * 0.7)));
    const tBannerHide = window.setTimeout(
      () => setShowBanner(false),
      Math.max(250, Math.floor(iconDuration * 0.7) + darkBannerHold)
    );
    timers.current.push(tBannerShow as unknown as number, tBannerHide as unknown as number);

    const t1 = window.setTimeout(() => {
      setPhase("code");
      const t2 = window.setTimeout(() => {
        setPhase("login");
        playLoginThenGrid();
      }, codeDuration);
      timers.current.push(t2 as unknown as number);
    }, iconDuration);
    timers.current.push(t1 as unknown as number);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Login auto-typing, apoi grid
  const playLoginThenGrid = () => {
    setTypedUser("");
    setPassLen(0);
    setStatus("");
    setCaretInUser(true);

    const chars = Array.from(username ?? "");
    let i = 0;

    const userMin = 120,
      userMax = 200; // ms per char
    const passMin = 80,
      passMax = 120;
    const passTotal = 12;
    const connectingDelay = 600;
    const verifyingDelay = 1200;
    const grantedHold = 650;

    const typeUser = () => {
      if (i < chars.length) {
        const delay = userMin + Math.random() * (userMax - userMin);
        const id = window.setTimeout(() => {
          const ch = chars[i] ?? "";
          setTypedUser((prev) => prev + ch);
          i++;
          typeUser();
        }, delay);
        timers.current.push(id as unknown as number);
      } else {
        // password bullets
        setCaretInUser(false);
        let p = 0;
        const typePass = () => {
          if (p < passTotal) {
            const delay = passMin + Math.random() * (passMax - passMin);
            const id = window.setTimeout(() => {
              setPassLen((len) => len + 1);
              p++;
              typePass();
            }, delay);
            timers.current.push(id as unknown as number);
          } else {
            // statuses
            setStatus("Connecting…");
            const idA = window.setTimeout(() => {
              setStatus("Verifying…");
              const idB = window.setTimeout(() => {
                setStatus("Access Granted");
                const idC = window.setTimeout(() => {
                  // trecem la grid
                  setPhase("grid");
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
  };

  // GRID stage logic: 3x3, cursor "plimbat" ~6s peste primele 8, apoi click pe “Stifyy Trading”
  const gridRef = useRef<HTMLDivElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const [hoveredTile, setHoveredTile] = useState<number | null>(null);
  const [clickedTile, setClickedTile] = useState<number | null>(null);

  useEffect(() => {
    if (phase !== "grid") return;

    // Pornește scanning-ul după ce layoutul e gata
    const startId = window.setTimeout(() => {
      startScanningSequence();
    }, 120);
    timers.current.push(startId as unknown as number);

    return () => {
      clearRaf();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const startScanningSequence = () => {
    const wrap = gridRef.current;
    const cursor = cursorRef.current;
    if (!wrap || !cursor) {
      const id = window.setTimeout(() => finish(), 300);
      timers.current.push(id as unknown as number);
      return;
    }

    const tiles = Array.from(wrap.querySelectorAll<HTMLDivElement>(".tile"));
    if (tiles.length !== totalTiles) {
      const id = window.setTimeout(() => finish(), 300);
      timers.current.push(id as unknown as number);
      return;
    }

    // helper: center coords of tile relative to wrap
    const getCenter = (el: HTMLElement) => {
      const w = wrap.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - w.left, y: r.top + r.height / 2 - w.top };
    };

    // Scanning time over first 8: ~6s total (mișcare + hover)
    // Setăm per-hop aproximativ: move ~350ms + hover ~350ms.
    const moveDur = 760;
    const hoverDur = 780;

    // Easing + curbură Bezier
    const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    const bezier = (p: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
      const inv = 1 - p;
      const bx = inv * inv * x0 + 2 * inv * p * cx + p * p * x1;
      const by = inv * inv * y0 + 2 * inv * p * cy + p * p * y1;
      return { x: bx, y: by };
    };

    // Pornim cursorul din primul tile
    const first = tiles[scanOrder[0]];
    let pos = getCenter(first);
    cursor.style.transform = `translate(${pos.x - 7}px, ${pos.y - 10}px)`;
    setHoveredTile(scanOrder[0]);

    // O funcție recursivă ce parcurge path-ul
    let stepIndex = 0;

    const goNext = () => {
      if (stepIndex >= scanOrder.length - 1) {
        // am ajuns la ultimul (index 8, “Stifyy Trading”) -> click
        clickFinal();
        return;
      }

      const fromIdx = scanOrder[stepIndex];
      const toIdx = scanOrder[stepIndex + 1];
      const fromTile = tiles[fromIdx];
      const toTile = tiles[toIdx];
      const start = getCenter(fromTile);
      const end = getCenter(toTile);

      // control point pentru curbă frumoasă
      const ctrlX = (start.x + end.x) / 2 + (Math.random() * 60 - 30);
      const ctrlY = (start.y + end.y) / 2 + (Math.random() * 60 - 30);

      const t0 = performance.now();

      const animateLeg = (now: number) => {
        const raw = Math.min(1, (now - t0) / moveDur);
        const p = easeInOutCubic(raw);
        const pt = bezier(p, start.x, start.y, ctrlX, ctrlY, end.x, end.y);
        cursor.style.transform = `translate(${pt.x - 7}px, ${pt.y - 10}px)`;
        if (raw < 1) {
          rafRef.current = requestAnimationFrame(animateLeg);
        } else {
          // hover scurt pe țintă
          setHoveredTile(toIdx);
          const hold = window.setTimeout(() => {
            stepIndex++;
            goNext();
          }, hoverDur);
          timers.current.push(hold as unknown as number);
        }
      };

      rafRef.current = requestAnimationFrame(animateLeg);
    };

    const clickFinal = () => {
      const targetIdx = scanOrder[scanOrder.length - 1]; // indexul 8
      const target = tiles[targetIdx];
      const w = wrap.getBoundingClientRect();
      const r = target.getBoundingClientRect();
      const cx = r.left + r.width / 2 - w.left;
      const cy = r.top + r.height / 2 - w.top;

      setHoveredTile(targetIdx);

      // mic overshoot înapoi, apoi click pulse
      const overshoot = 12;
      const midX = cx + (Math.random() < 0.5 ? overshoot : -overshoot);
      const midY = cy + (Math.random() < 0.5 ? overshoot : -overshoot);

      const t0 = performance.now();
      const leg1 = 220;
      const leg2 = 180;

      const curPos = (() => {
        const m = cursor.style.transform.match(/translate\(([^p]+)px,\s*([^p]+)px\)/);
        if (m) return { x: parseFloat(m[1]) + 7, y: parseFloat(m[2]) + 10 };
        return { x: pos.x, y: pos.y };
      })();

      const anim1 = (now: number) => {
        const p = Math.min(1, (now - t0) / leg1);
        const e = easeInOutCubic(p);
        const x = curPos.x + (midX - curPos.x) * e;
        const y = curPos.y + (midY - curPos.y) * e;
        cursor.style.transform = `translate(${x - 7}px, ${y - 10}px)`;
        if (p < 1) rafRef.current = requestAnimationFrame(anim1);
        else {
          const t1 = performance.now();
          const anim2 = (now2: number) => {
            const p2 = Math.min(1, (now2 - t1) / leg2);
            const e2 = easeInOutCubic(p2);
            const x2 = midX + (cx - midX) * e2;
            const y2 = midY + (cy - midY) * e2;
            cursor.style.transform = `translate(${x2 - 7}px, ${y2 - 10}px)`;
            if (p2 < 1) rafRef.current = requestAnimationFrame(anim2);
            else {
              // click vizual:
              setClickedTile(targetIdx);
              target.classList.add("clicked");
              const ripple = document.createElement("div");
              ripple.className = "ripple";
              ripple.style.left = `${cx}px`;
              ripple.style.top = `${cy}px`;
              wrap.appendChild(ripple);
              setTimeout(() => ripple.remove(), 600);

              // apoi ieșire
              const hold = window.setTimeout(() => finish(), 900);
              timers.current.push(hold as unknown as number);
            }
          };
          rafRef.current = requestAnimationFrame(anim2);
        }
      };

      rafRef.current = requestAnimationFrame(anim1);
    };

    // începem secvența
    goNext();
  };

  if (!active) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Dark Web Prelude" onClick={skipAll} style={S.backdrop}>
      <style>{CSS}</style>

      {/* Banner “DARK WEB” sus când se deschide/icon click */}
      <div className={`dark-banner ${showBanner ? "show" : ""}`}>{darkBannerText}</div>

      {/* Phase: desktop icon */}
      {phase === "icon" && (
        <div className="stage stage-icon">
          <div className="fake-desktop">
            <div className="dw-icon pulse">
              <div className="dw-mark">◎</div>
            </div>
            <div className="hint">Auto-connect… Press S to skip</div>
            <div className="fake-cursor" />
          </div>
        </div>
      )}

      {/* Phase: code stream (cu “Stifyy Reghele” puțin mai mare și îngroșat) */}
      {phase === "code" && <CodeStream duration={codeDuration} hiddenLine="Stifyy Reghele" />}

      {/* Phase: dark web login */}
      {phase === "login" && (
        <div className="stage stage-login">
          <div className="login-shell gradient-line">
            <div className="hdr">
              <div className="glyph">◈</div>
              <div className="title">Dark Node Gateway</div>
            </div>

            <div className="lbl">Account</div>
            <div className="input mono">
              <span>{typedUser}</span>
              {caretInUser && <span className="caret" />}
            </div>

            <div className="lbl">Key</div>
            <div className="input mono">
              <span>{passLen > 0 ? "•".repeat(passLen) : ""}</span>
              {!caretInUser && <span className="caret" />}
            </div>

            <button className="btn-sheen">Enter</button>

            <div className={`status ${status === "Access Granted" ? "ok" : ""}`} aria-live="polite">
              {status}
            </div>
          </div>
        </div>
      )}

      {/* Phase: grid 3x3 cu foldere mari și nume deasupra; cursorul “scanează” ~6s, apoi click pe Stifyy Trading */}
      {phase === "grid" && (
        <div className="stage stage-grid">
          <div className="grid-wrap gradient-line" ref={gridRef}>
            <div className="grid-title">Secure Workspace</div>
            <div className="grid grid-3x3">
              {Array.from({ length: totalTiles }).map((_, i) => (
                <div
                  key={i}
                  className={`tile ${hoveredTile === i ? "hover" : ""} ${clickedTile === i ? "active" : ""}`}
                >
                  <div className="folder-label mono">{folderNames[i] ?? `Folder ${i + 1}`}</div>
                  <div className="icon">
                    <div className="icon-glyph">▦</div>
                  </div>
                </div>
              ))}
            </div>

            {/* cursor local în wrap */}
            <div className="cursor" ref={cursorRef} />

            <div className="hint top-left">Browsing workspace…</div>
            <div className="hint top-right">Press S to skip</div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========= Code Stream Component ========= */
function CodeStream({
  duration = 3800,
  hiddenLine = "Stifyy Reghele",
}: {
  duration?: number;
  hiddenLine?: string;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [start] = useState<number>(() => performance.now());
  const [ended, setEnded] = useState(false);

  const pool = useMemo(() => {
    const words = [
      "xor",
      "mux",
      "heap",
      "node",
      "sock",
      "bind",
      "auth",
      "salt",
      "nonce",
      "hash",
      "bridge",
      "relay",
      "tls1_3",
      "curve25519",
      "blake3",
      "chacha",
      "salsa",
      "aes",
      "rsa",
      "ecdsa",
      "daemon",
      "hydra",
      "gateway",
      "mirror",
      "proxy",
      "tor",
      "i2p",
      "mixnet",
      "zks",
      "rollup",
      "236a",
      "0x0f",
      "7e",
      "b7",
      "cd",
      "a1",
      "ff",
      "00",
      "13",
      "9d",
    ];
    const mkLine = () => {
      const n = 6 + Math.floor(Math.random() * 22);
      const arr: string[] = [];
      for (let i = 0; i < n; i++) {
        const pick = words[Math.floor(Math.random() * words.length)];
        arr.push(Math.random() < 0.35 ? `${pick}:${Math.random().toString(16).slice(2, 6)}` : pick);
      }
      return arr.join("  ");
    };
    const lines: string[] = [];
    for (let i = 0; i < 180; i++) lines.push(mkLine());
    // inject hidden line once (stilat puțin mai mare/bold)
    const idx = 20 + Math.floor(Math.random() * 80);
    lines[idx] = `${lines[idx]}    /* ${hiddenLine} */`;
    return lines;
  }, [hiddenLine]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let raf = 0;

    const lineH = 16;
    const totalScroll = lineH * pool.length + 240;

    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const y = p * totalScroll;
      el.style.transform = `translateY(${-y}px)`;
      if (p < 1) raf = requestAnimationFrame(tick);
      else setEnded(true);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [duration, pool.length, start]);

  return (
    <div className="stage stage-code">
      <div className="code-wrap" aria-hidden ref={wrapRef}>
        {pool.map((ln, i) => {
          const a = ln.indexOf("/* ");
          const b = ln.indexOf(" */");
          const hasHidden = a !== -1 && b !== -1 && b > a + 3;
          if (!hasHidden) {
            return (
              <div key={i} className="code-line">
                {ln}
              </div>
            );
          }
          const before = ln.slice(0, a);
          const inner = ln.slice(a + 3, b); // inside comment
          const after = ln.slice(b + 3);
          return (
            <div key={i} className="code-line hidden-line">
              {before}
              <span className="hl-code-comment">/* </span>
              <span className="hl-phrase">{inner}</span>
              <span className="hl-code-comment"> */</span>
              {after}
            </div>
          );
        })}
        {Array.from({ length: 16 }).map((_, i) => (
          <div key={`pad-${i}`} className="code-line">
            {" "}
          </div>
        ))}
      </div>
      {!ended && <div className="scan-sheen" />}
      <div className="hint top-left">Establishing dark channel…</div>
      <div className="hint top-right">Press S to skip</div>
    </div>
  );
}

/* ========= Styles ========= */
const S: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 99998,
    background:
      "radial-gradient(90% 70% at 10% 0%, rgba(18,35,22,0.4), transparent 60%), radial-gradient(80% 60% at 90% 100%, rgba(0,40,30,0.35), transparent 60%), #020b08",
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
  },
};

const CSS = `
:root { --green: #22c55e; --g2: #16a34a; --gdim: #0f4526; --ink: #d1fae5; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }

.stage { position: relative; width: 100vw; height: 100vh; display: grid; place-items: center; }

/* DARK WEB banner */
.dark-banner {
  position: fixed;
  top: 16px; left: 50%;
  transform: translateX(-50%) translateY(-8px);
  background: rgba(3,14,10,0.92);
  border: 1px solid rgba(34,197,94,0.35);
  border-radius: 12px;
  padding: 8px 18px;
  color: #caffea;
  font-weight: 900;
  letter-spacing: 3px;
  font-size: 20px;
  text-shadow: 0 0 12px rgba(34,197,94,0.45);
  opacity: 0;
  pointer-events: none;
  filter: drop-shadow(0 10px 30px rgba(0,0,0,0.45));
  transition: transform .35s ease, opacity .35s ease;
  z-index: 99999;
}
.dark-banner.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

/* ICON STAGE */
.fake-desktop {
  position: relative;
  width: min(660px, 88vw);
  height: min(420px, 70vh);
  border-radius: 16px;
  background:
    radial-gradient(60% 60% at 15% 10%, rgba(34,197,94,0.08), transparent 60%),
    radial-gradient(70% 60% at 85% 80%, rgba(16,163,74,0.08), transparent 60%),
    #020b08;
  border: 1px solid rgba(255,255,255,0.06);
  box-shadow: 0 30px 80px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06);
  display: grid; place-items: center;
  overflow: hidden;
}
.dw-icon {
  width: 96px; height: 96px; border-radius: 22px;
  background: linear-gradient(180deg, #0c2a1c, #05150f);
  border: 1px solid rgba(34,197,94,0.45);
  box-shadow: 0 0 0 0 rgba(34,197,94,0.35), 0 10px 30px rgba(0,0,0,0.4);
  display: grid; place-items: center; position: relative;
}
.dw-icon.pulse { animation: pulse 1.3s infinite; }
@keyframes pulse {
  0% { box-shadow: 0 0 0 0 rgba(34,197,94,0.35), 0 10px 30px rgba(0,0,0,0.4); }
  70% { box-shadow: 0 0 0 18px rgba(34,197,94,0), 0 10px 30px rgba(0,0,0,0.4); }
  100% { box-shadow: 0 0 0 0 rgba(34,197,94,0), 0 10px 30px rgba(0,0,0,0.4); }
}
.dw-mark { color: var(--green); font-size: 34px; text-shadow: 0 0 18px rgba(34,197,94,0.55); }

.fake-cursor {
  --x: 65%; --y: 52%;
  position: absolute; width: 14px; height: 20px; background: #e5fff3;
  clip-path: polygon(0 0, 100% 50%, 0 100%);
  filter: drop-shadow(0 0 8px rgba(34,197,94,0.5));
  left: var(--x); top: var(--y);
  animation: moveCursor 1.2s ease-in-out 0.15s forwards, click 0.32s ease 1.38s forwards;
}
@keyframes moveCursor {
  0%   { left: 5%; top: 12%; transform: translate(-6px, -6px) scale(0.96); }
  100% { left: 50%; top: 50%; transform: translate(-6px, -6px) scale(1); }
}
@keyframes click {
  0%   { transform: translate(-6px,-6px) scale(1); }
  50%  { transform: translate(-6px,-6px) scale(0.9); }
  100% { transform: translate(-6px,-6px) scale(1); }
}

.hint {
  position: absolute; bottom: 12px; left: 12px; color: #8bd8a7; font-size: 12px; opacity: 0.8;
}
.hint.top-left { top: 10px; left: 12px; bottom: auto; }
.hint.top-right { top: 10px; right: 12px; left: auto; bottom: auto; }

/* CODE STAGE */
.stage-code { width: 100%; height: 100%; overflow: hidden; background: #03140e; }
.code-wrap {
  position: absolute; left: 0; right: 0; top: 60px;
  display: flex; flex-direction: column; gap: 0;
  padding-left: min(8vw, 80px);
  will-change: transform;
}
.code-line {
  color: #8ff0b8; opacity: 0.8;
  font: 12px/16px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  text-shadow: 0 0 6px rgba(34,197,94,0.35);
  white-space: pre;
}
.code-line.hidden-line { opacity: 0.55; }
.hl-code-comment { opacity: 0.45; }
.hl-phrase {
  font-weight: 800;           /* îngroșat */
  font-size: 12.5px;          /* puțin mai mare */
  color: #b8ffd9;
  letter-spacing: 0.3px;
  text-shadow: 0 0 6px rgba(34,197,94,0.35);
  filter: blur(0.05px);
}

.scan-sheen {
  position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(to bottom, rgba(34,197,94,0.05), rgba(34,197,94,0.05) 2px, transparent 3px, transparent 6px);
  animation: scan 2.3s linear infinite;
}
@keyframes scan { 0% { background-position-y: 0; } 100% { background-position-y: 100%; } }

/* LOGIN STAGE */
.stage-login { width: 100%; height: 100%; display: grid; place-items: center; background:
  radial-gradient(60% 50% at 50% 20%, rgba(34,197,94,0.12), transparent 60%),
  #030c09;
}
.login-shell {
  width: min(460px, 90vw);
  background: rgba(4,20,12,0.9);
  border: 1px solid rgba(34,197,94,0.3);
  border-radius: 14px;
  padding: 16px;
  box-shadow: 0 30px 80px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06);
  position: relative;
  animation: pop .35s ease-out both;
}
@keyframes pop { from { transform: translateY(6px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }

.gradient-line::before {
  content: "";
  position: absolute; inset: 0; border-radius: 14px; padding: 1px;
  background: linear-gradient(135deg, rgba(34,197,94,0.45), rgba(16,163,74,0.35), rgba(20,184,166,0.35));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude; pointer-events: none;
}

.hdr { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.glyph { color: var(--green); text-shadow: 0 0 12px rgba(34,197,94,0.6); }
.title { color: #d2ffe9; font-weight: 800; letter-spacing: .4px; }

.lbl { color: #9adbb2; font-size: 12px; margin: 8px 0 6px; }
.input {
  height: 42px; border-radius: 10px; background: #06150e;
  border: 1px solid rgba(34,197,94,0.25); padding: 0 12px; display: flex; align-items: center;
  color: #eafff4; font-size: 14px; letter-spacing: 0.2px; overflow: hidden;
}
.caret {
  width: 9px; height: 18px; margin-left: 6px; border-radius: 2px;
  background: linear-gradient(180deg, rgba(34,197,94,0.9), rgba(16,163,74,0.9));
  filter: drop-shadow(0 0 6px rgba(34,197,94,0.6));
  animation: caretBlink .55s step-end infinite;
}
@keyframes caretBlink { 50% { opacity: 0; } }

.btn-sheen {
  margin-top: 14px; width: 100%; height: 44px; border-radius: 10px; border: 0; cursor: pointer;
  color: #eafff4; font-weight: 900; letter-spacing: .4px;
  background: linear-gradient(135deg, #0f5c3a, #13a150, #1fd474);
  position: relative; overflow: hidden;
  box-shadow: 0 10px 26px rgba(0,0,0,0.5);
}
.btn-sheen::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(120deg, rgba(255,255,255,0.2), transparent 40%, rgba(255,255,255,0.18) 60%, transparent 100%);
  background-size: 220% 100%; transform: translateX(-35%); opacity: 0; transition: opacity .2s ease, transform .6s ease;
}
.btn-sheen:hover::after { opacity: 1; transform: translateX(12%); }

.status { margin-top: 10px; color: #8bd8a7; font-size: 12.5px; }
.status.ok { color: #34d399; text-shadow: 0 0 10px rgba(52,211,153,0.35); }

/* GRID STAGE (3x3, tile mare + nume) */
.stage-grid {
  width: 100%; height: 100%;
  display: grid; place-items: center;
  background: radial-gradient(60% 50% at 50% 20%, rgba(34,197,94,0.12), transparent 60%), #020c08;
}
.grid-wrap {
  position: relative;
  width: min(880px, 94vw);
  height: min(560px, 82vh);
  border-radius: 16px;
  background: rgba(3, 18, 12, 0.9);
  border: 1px solid rgba(34,197,94,0.28);
  box-shadow: 0 30px 80px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06);
  overflow: hidden;
  padding: 16px;
}
.grid-title {
  color: #c9ffe6; font-weight: 800; letter-spacing: .4px; margin-bottom: 10px;
}
.grid {
  width: 100%; height: calc(100% - 30px);
}
.grid-3x3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 14px; /* iconițe mai mari, spațiu mai sănătos */
}
.tile {
  position: relative;
  border-radius: 12px;
  background: linear-gradient(180deg, #05180f, #03140e);
  border: 1px solid rgba(34,197,94,0.16);
  display: grid; place-items: center;
  transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease, background .18s ease;
  overflow: hidden;
}
.tile::after {
  content:""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(120% 100% at 50% 0%, rgba(34,197,94,0.08), transparent 60%);
  opacity: 0; transition: opacity .18s ease;
}
.tile.hover::after { opacity: 1; }
.tile.hover, .tile.active {
  border-color: rgba(34,197,94,0.45);
  box-shadow: 0 0 0 1px rgba(34,197,94,0.25) inset, 0 18px 36px rgba(0,0,0,0.45);
  transform: translateY(-1px);
}
.folder-label {
  position: absolute; top: 8px; left: 10px; right: 10px;
  color: #bbf7d0; font-size: 12px; letter-spacing: 0.2px; opacity: 0.9;
  text-overflow: ellipsis; white-space: nowrap; overflow: hidden;
}
.icon {
  width: min(96px, 22vmin); height: min(84px, 19vmin);
  border-radius: 14px;
  border: 1px solid rgba(34,197,94,0.22);
  background: linear-gradient(180deg, rgba(9,41,26,0.85), rgba(4,24,17,0.85));
  display: grid; place-items: center;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 10px 26px rgba(0,0,0,0.35);
}
.icon-glyph {
  color: #2dd37a; font-size: min(28px, 6vmin);
  text-shadow: 0 0 14px rgba(45,211,122,0.45);
}
.ripple {
  position: absolute; width: 10px; height: 10px; border-radius: 50%;
  transform: translate(-50%, -50%) scale(0.4);
  background: radial-gradient(circle, rgba(45,211,122,0.45) 0%, rgba(45,211,122,0.0) 70%);
  animation: ripple .6s ease-out forwards;
  pointer-events: none;
}
@keyframes ripple {
  to { transform: translate(-50%, -50%) scale(7); opacity: 0; }
}

/* cursor în grid-wrap (poziționat via transform) */
.cursor {
  position: absolute; width: 14px; height: 20px; background: #e5fff3;
  clip-path: polygon(0 0, 100% 50%, 0 100%);
  filter: drop-shadow(0 0 8px rgba(34,197,94,0.35));
  left: 0; top: 0; transform: translate(-9999px, -9999px);
}
`;
