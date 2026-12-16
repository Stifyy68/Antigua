"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { sfx, isSfxOn, audioReady } from "./sfx";

type Phase = "icon" | "code" | "login" | "grid" | "done";

export default function DarkWebIntro({
  showOnce = false,                 // rulează la fiecare refresh dacă rămâne false
  storageKey = "stifyy_darkweb_intro_seen_v3",
  onFinish,
  username = "D169cm",              // contul pentru login dark web (actualizat)
  // Timings
  iconDuration = 1200,              // ms: icon stage
  codeDuration = 2400,              // ms: durata pentru codul verde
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
  const [leaving, setLeaving] = useState(false);
  const [started, setStarted] = useState(false);
  const startedRef = useRef(false);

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

    // Ecran de start: browserul permite sunet doar după un click / tastă.
    // Dacă sunetul e deja permis (sau oprit de utilizator) pornim direct.
    if (reduceMotion || !isSfxOn() || audioReady()) {
      startedRef.current = true;
      setStarted(true);
    }

    const onKey = (e: KeyboardEvent) => {
      if (!startedRef.current) {
        startNow();
        return;
      }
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

  const startNow = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    window.setTimeout(() => sfx.boot(), 90); // lasă contextul audio să se trezească
    setStarted(true);
  };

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
    if (!active || !started) return;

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
    const tBannerShow = window.setTimeout(() => { setShowBanner(true); sfx.whoosh(); }, Math.max(250, Math.floor(iconDuration * 0.7)));
    const tBannerHide = window.setTimeout(
      () => setShowBanner(false),
      Math.max(250, Math.floor(iconDuration * 0.7) + darkBannerHold)
    );
    timers.current.push(tBannerShow as unknown as number, tBannerHide as unknown as number);
    // click-ul cursorului pe icon
    const tIconClick = window.setTimeout(() => sfx.click(), 950);
    timers.current.push(tIconClick as unknown as number);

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
  }, [active, started]);

  // Login auto-typing, apoi grid
  const playLoginThenGrid = () => {
    setTypedUser("");
    setPassLen(0);
    setStatus("");
    setCaretInUser(true);

    const chars = Array.from(username ?? "");
    let i = 0;

    const userMin = 65,
      userMax = 105; // ms per char
    const passMin = 42,
      passMax = 68;
    const passTotal = 12;
    const connectingDelay = 300;
    const verifyingDelay = 650;
    const grantedHold = 450;

    const typeUser = () => {
      if (i < chars.length) {
        const delay = userMin + Math.random() * (userMax - userMin);
        const id = window.setTimeout(() => {
          const ch = chars[i] ?? "";
          setTypedUser((prev) => prev + ch);
          sfx.tick();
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
              sfx.dot();
              p++;
              typePass();
            }, delay);
            timers.current.push(id as unknown as number);
          } else {
            // statuses
            sfx.enter();
            setStatus("Connecting…");
            const idA = window.setTimeout(() => {
              setStatus("Verifying…");
              sfx.blip(3);
              const idB = window.setTimeout(() => {
                setStatus("Access Granted");
                sfx.grant();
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

    // Geometrie (relativ la wrap)
    const wr = wrap.getBoundingClientRect();
    const rects = tiles.map((t) => {
      const r = t.getBoundingClientRect();
      return { l: r.left - wr.left, t: r.top - wr.top, w: r.width, h: r.height };
    });

    // Punctele prin care trece cursorul: pornește de lângă titlu, apoi folderele (ușor decentrate, ca o mână reală),
    // iar ultimul (Stifyy Trading) e centrat exact.
    const lastK = scanOrder.length - 1;
    const pts = [
      { x: wr.width * 0.1, y: wr.height * 0.14 },
      ...scanOrder.map((idx, k) => {
        const r = rects[idx];
        const jx = k === lastK ? 0 : (Math.random() - 0.5) * r.w * 0.28;
        const jy = k === lastK ? 0 : (Math.random() - 0.5) * r.h * 0.22;
        return { x: r.l + r.w / 2 + jx, y: r.t + r.h / 2 + jy };
      }),
    ];

    // Spline Catmull-Rom: traiectorie continuă, fără opriri sau colțuri între foldere
    const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
      0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
    const pathAt = (u: number) => {
      const i = Math.min(pts.length - 2, Math.max(0, Math.floor(u)));
      const t = u - i;
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      return { x: cr(p0.x, p1.x, p2.x, p3.x, t), y: cr(p0.y, p1.y, p2.y, p3.y, t) };
    };
    const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

    const segDur = 400;                       // ms per folder
    const totalDur = segDur * (pts.length - 1);
    const settle = 200;                       // ms de aliniere finală înainte de click
    let cx = pts[0].x, cy = pts[0].y;
    let hovered = -1;
    let clicked = false;
    const t0 = performance.now();
    let last = t0;

    const place = () => {
      // vârful săgeții (≈2,1 în SVG) cade exact pe punct
      cursor.style.transform = `translate3d(${(cx - 2).toFixed(1)}px, ${(cy - 1).toFixed(1)}px, 0)`;
    };
    place();

    const hitTest = () => {
      let h = -1;
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (cx >= r.l && cx <= r.l + r.w && cy >= r.t && cy <= r.t + r.h) { h = i; break; }
      }
      if (h !== hovered) {
        hovered = h;
        setHoveredTile(h === -1 ? null : h);
        if (h !== -1) sfx.blip(h);
      }
    };

    const doClick = () => {
      if (clicked) return;
      clicked = true;
      const targetIdx = scanOrder[lastK];
      const target = tiles[targetIdx];
      cursor.classList.add("press");
      const id1 = window.setTimeout(() => {
        setClickedTile(targetIdx);
        sfx.click();
        target.classList.add("clicked");
        const ripple = document.createElement("div");
        ripple.className = "ripple";
        ripple.style.left = `${cx}px`;
        ripple.style.top = `${cy}px`;
        wrap.appendChild(ripple);
        window.setTimeout(() => ripple.remove(), 700);
        const id2 = window.setTimeout(() => cursor.classList.remove("press"), 140);
        const id3 = window.setTimeout(() => {
          setLeaving(true);
          const out = window.setTimeout(() => finish(), 420);
          timers.current.push(out as unknown as number);
        }, 650);
        timers.current.push(id2 as unknown as number, id3 as unknown as number);
      }, 110);
      timers.current.push(id1 as unknown as number);
    };

    const frame = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      const el = now - t0;

      // timp -> parametru pe spline; încetinește lângă foldere dar nu se oprește complet
      const clampedEl = Math.min(el, totalDur);
      const seg = Math.min(pts.length - 2, Math.floor(clampedEl / segDur));
      const p = Math.min(1, (clampedEl - seg * segDur) / segDur);
      const e = p * 0.55 + easeInOutCubic(p) * 0.45;
      const tgt = pathAt(seg + e);

      // urmărire cu inerție ușoară (independentă de FPS)
      const a = 1 - Math.exp(-dt / 55);
      cx += (tgt.x - cx) * a;
      cy += (tgt.y - cy) * a;
      place();
      hitTest();

      if (el < totalDur + settle) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        cx = pts[pts.length - 1].x;
        cy = pts[pts.length - 1].y;
        place();
        hitTest();
        doClick();
      }
    };

    rafRef.current = requestAnimationFrame(frame);
  };

  if (!active) return null;

  const phaseLabel: Record<Phase, string> = {
    icon: "Initializing",
    code: "Opening channel",
    login: "Authenticating",
    grid: "Workspace",
    done: "Done",
  };
  const steps: Phase[] = ["icon", "code", "login", "grid"];
  const stepIdx = steps.indexOf(phase);
  const loginLvl = status === "Connecting…" ? 1 : status === "Verifying…" ? 2 : status === "Access Granted" ? 3 : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dark Web Prelude"
      onClick={() => (startedRef.current ? skipAll() : startNow())}
      style={S.backdrop}
      className={`dw-root ${leaving ? "leaving" : ""}`}
    >
      <style>{CSS}</style>

      {/* Atmosferă */}
      <div className="bg-grid" />
      <div className="bg-glow" />
      <div className="bg-vignette" />
      <div className="bg-crt" />

      {/* Banner DARK WEB */}
      <div className={`dark-banner ${showBanner ? "show" : ""}`}>
        <span className="db-corner tl" /><span className="db-corner tr" />
        <span className="db-corner bl" /><span className="db-corner br" />
        <span className="db-dot" />
        <span className="db-text" data-text={darkBannerText}>{darkBannerText}</span>
      </div>

      {/* HUD global */}
      <div className="hud hud-tl mono">
        <span className="live-dot" />
        <span>SECURE LINK</span>
        <span className="sep">/</span>
        <span className="dim">{started ? phaseLabel[phase] : "Standby"}</span>
      </div>
      <div className="hud hud-tr mono">
        <kbd>S</kbd><span className="dim">skip</span>
      </div>
      <div className="hud hud-bc" aria-hidden>
        {steps.map((st, i) => (
          <div key={st} className={`step ${i < stepIdx ? "done" : ""} ${i === stepIdx ? "on" : ""}`}>
            <span className="bar" />
          </div>
        ))}
      </div>

      {/* Flash scurt la fiecare schimbare de fază */}
      {started && <div key={phase} className="flash" />}

      {/* Ecran de start (deblochează sunetul) */}
      {!started && (
        <div className="stage gate">
          <div className="gate-orb"><OnionMark size={56} /></div>
          <div className="gate-title mono">DARK NODE <span className="dim">//</span> STANDBY</div>
          <button type="button" className="gate-btn">Inițializează conexiunea</button>
          <div className="gate-hint mono"><kbd>click</kbd> sau orice tastă <span className="dim">· sunet activat</span></div>
        </div>
      )}

      {/* Phase: desktop icon */}
      {started && phase === "icon" && (
        <div className="stage stage-icon">
          <div className="desk">
            <div className="win-bar"><i /><i /><i /><span className="mono">desktop · session 0x7f3a</span></div>
            <div className="icon-wrap">
              <div className="dw-icon pulse"><OnionMark size={44} /></div>
              <div className="dw-name mono">Dark Node</div>
            </div>
            <div className="taskbar mono">
              <span className="tb-dot" /><span>online</span>
              <span className="tb-right">tor · 3 hops</span>
            </div>
            <div className="fake-cursor" />
          </div>
        </div>
      )}

      {/* Phase: code stream */}
      {started && phase === "code" && <CodeStream duration={codeDuration} hiddenLine="Stifyy Reghele" />}

      {/* Phase: dark web login */}
      {started && phase === "login" && (
        <div className="stage stage-login">
          <div className={`login-shell glass ${loginLvl === 3 ? "granted" : ""}`}>
            <div className="win-bar"><i /><i /><i /><span className="mono">gateway.onion · tty1</span></div>
            <div className="login-body">
              <div className="brand">
                <div className="brand-mark"><OnionMark size={26} /></div>
                <div>
                  <div className="title">Dark Node Gateway</div>
                  <div className="sub mono">encrypted · 3 hops · no logs</div>
                </div>
              </div>

              <div className="lbl mono">ACCOUNT</div>
              <div className="input mono">
                <span className="prompt">&gt;</span>
                <span>{typedUser}</span>
                {caretInUser && <span className="caret" />}
              </div>

              <div className="lbl mono">KEY</div>
              <div className="input mono">
                <span className="prompt">&gt;</span>
                <span className="dots">{passLen > 0 ? "•".repeat(passLen) : ""}</span>
                {!caretInUser && <span className="caret" />}
              </div>

              <button className="btn-sheen">Enter</button>

              <div className="lvl" aria-hidden>
                <span className={loginLvl >= 1 ? "on" : ""} />
                <span className={loginLvl >= 2 ? "on" : ""} />
                <span className={loginLvl >= 3 ? "on" : ""} />
              </div>
              <div className={`status mono ${loginLvl === 3 ? "ok" : ""}`} aria-live="polite">
                {status || " "}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Phase: workspace 3x3 */}
      {started && phase === "grid" && (
        <div className="stage stage-grid">
          <div className="grid-wrap glass" ref={gridRef}>
            <div className="win-bar">
              <i /><i /><i />
              <span className="mono">secure-workspace · {totalTiles} items</span>
              <span className="win-right mono"><b className="live-dot" /> online</span>
            </div>
            <div className="grid-pad">
              <div className="grid-head">
                <div className="grid-title">Secure Workspace</div>
                <div className="crumbs mono">/ root / vault / <b>shared</b></div>
              </div>
              <div className="grid grid-3x3">
                {Array.from({ length: totalTiles }).map((_, i) => (
                  <div
                    key={i}
                    className={`tile ${hoveredTile === i ? "hover" : ""} ${clickedTile === i ? "active" : ""}`}
                  >
                    <span className="t-idx mono">{String(i + 1).padStart(2, "0")}</span>
                    <span className="t-corner tl" /><span className="t-corner br" />
                    <div className="icon"><FolderIcon /></div>
                    <div className="folder-label mono">{folderNames[i] ?? `Folder ${i + 1}`}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* cursor local în wrap */}
            <div className="cursor" ref={cursorRef} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ========= Mici SVG-uri ========= */
function OnionMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
      <circle cx="24" cy="24" r="20" stroke="currentColor" strokeWidth="1.6" opacity=".35" />
      <circle cx="24" cy="24" r="13" stroke="currentColor" strokeWidth="1.8" opacity=".7" />
      <circle cx="24" cy="24" r="6" fill="currentColor" />
      <path d="M24 4v6M24 38v6M4 24h6M38 24h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 64 52" width="100%" height="100%" fill="none" aria-hidden>
      <path d="M4 10a5 5 0 0 1 5-5h14l6 7h26a5 5 0 0 1 5 5v27a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V10Z"
        fill="url(#fg)" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4 18h56" stroke="currentColor" strokeWidth="1.2" opacity=".35" />
      <defs>
        <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity=".22" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".05" />
        </linearGradient>
      </defs>
    </svg>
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
    const stop = sfx.stream();
    return () => stop();
  }, []);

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
      <div className="code-mask" />
      {!ended && <div className="scan-sheen" />}
      <div className="code-progress mono">
        <div className="lbl">Establishing dark channel…</div>
        <div className="rail">
          <div className="fill" style={{ animationDuration: `${duration}ms` }} />
        </div>
      </div>
    </div>
  );
}

/* ========= Styles ========= */
const S: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 99998,
    background: "#010806",
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
    overflow: "hidden",
  },
};

const CSS = `
.dw-root {
  --g: #3dff9a; --g2: #19c37d; --gd: rgba(61,255,154,.14); --gl: rgba(61,255,154,.32);
  --cy: #22d3ee; --ink: #dcfff0; --mut: #7fb59b; --panel: rgba(4,16,11,.78);
  color: var(--ink);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  transition: opacity .42s ease, transform .42s ease, filter .42s ease;
}
.dw-root.leaving { opacity: 0; transform: scale(1.025); filter: blur(6px); }
.dw-root * { box-sizing: border-box; }
.mono { font-family: ui-monospace, "JetBrains Mono", SFMono-Regular, Menlo, Consolas, monospace; }
.dim { color: var(--mut); }

.stage { position: relative; width: 100vw; height: 100vh; display: grid; place-items: center; z-index: 2; }

/* ---------- atmosfera ---------- */
.bg-grid {
  position: absolute; inset: 0; z-index: 0; pointer-events: none;
  background-image:
    linear-gradient(rgba(61,255,154,.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(61,255,154,.045) 1px, transparent 1px);
  background-size: 44px 44px;
  mask-image: radial-gradient(70% 60% at 50% 45%, #000 20%, transparent 80%);
  -webkit-mask-image: radial-gradient(70% 60% at 50% 45%, #000 20%, transparent 80%);
  animation: gridDrift 18s linear infinite;
}
@keyframes gridDrift { to { background-position: 44px 44px, 44px 44px; } }
.bg-glow {
  position: absolute; inset: 0; z-index: 0; pointer-events: none;
  background:
    radial-gradient(50% 40% at 50% 0%, rgba(61,255,154,.13), transparent 70%),
    radial-gradient(45% 40% at 90% 100%, rgba(34,211,238,.08), transparent 70%);
}
.bg-vignette {
  position: absolute; inset: 0; z-index: 3; pointer-events: none;
  background: radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,.65));
}
.bg-crt {
  position: absolute; inset: 0; z-index: 4; pointer-events: none; opacity: .5;
  background: repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0 2px, rgba(0,0,0,.18) 2px 3px);
  mix-blend-mode: multiply;
}

/* ---------- HUD ---------- */
.hud { position: fixed; z-index: 10; font-size: 11.5px; letter-spacing: .14em; text-transform: uppercase;
  display: flex; align-items: center; gap: 8px; color: var(--ink); pointer-events: none; user-select: none; }
.hud-tl { top: 18px; left: 22px; }
.hud-tr { top: 18px; right: 22px; }
.hud .sep { opacity: .35; }
.live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--g); box-shadow: 0 0 10px var(--g); display: inline-block; animation: blink 1.6s ease-in-out infinite; }
@keyframes blink { 50% { opacity: .3; } }
kbd { font: inherit; border: 1px solid var(--gl); border-bottom-width: 2px; border-radius: 6px; padding: 2px 7px; background: rgba(61,255,154,.06); color: var(--g); }
.hud-bc { bottom: 26px; left: 50%; transform: translateX(-50%); gap: 8px; }
.hud-bc .step { width: 54px; height: 3px; border-radius: 3px; background: rgba(255,255,255,.08); overflow: hidden; }
.hud-bc .step .bar { display: block; height: 100%; width: 0; background: var(--g); box-shadow: 0 0 10px var(--g); transition: width .5s ease; }
.hud-bc .step.done .bar { width: 100%; opacity: .55; }
.hud-bc .step.on .bar { width: 100%; }

/* ---------- banner ---------- */
.dark-banner {
  position: fixed; top: 64px; left: 50%; z-index: 20;
  transform: translateX(-50%) translateY(-10px) scale(.96);
  padding: 12px 30px; display: flex; align-items: center; gap: 14px;
  background: rgba(2,12,8,.9); border: 1px solid var(--gl); border-radius: 4px;
  box-shadow: 0 0 40px rgba(61,255,154,.18), inset 0 0 24px rgba(61,255,154,.06);
  opacity: 0; pointer-events: none;
  transition: transform .4s cubic-bezier(.2,.9,.3,1.2), opacity .3s ease;
}
.dark-banner.show { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
.db-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--g); box-shadow: 0 0 14px var(--g); animation: blink 1s infinite; }
.db-text { position: relative; font-weight: 800; font-size: 22px; letter-spacing: .5em; padding-left: .5em; color: var(--ink); text-shadow: 0 0 18px rgba(61,255,154,.55); }
.db-text::before, .db-text::after { content: attr(data-text); position: absolute; inset: 0; padding-left: .5em; opacity: .7; }
.db-text::before { color: var(--cy); transform: translateX(-1.5px); clip-path: inset(0 0 55% 0); animation: glitchA 2.2s steps(1) infinite; }
.db-text::after  { color: #ff3d7f; transform: translateX(1.5px);  clip-path: inset(55% 0 0 0); animation: glitchB 2.2s steps(1) infinite; }
@keyframes glitchA { 0%,86%,100% { opacity: 0; } 88%,92% { opacity: .8; transform: translateX(-3px); } }
@keyframes glitchB { 0%,84%,100% { opacity: 0; } 86%,90% { opacity: .8; transform: translateX(3px); } }
.db-corner { position: absolute; width: 9px; height: 9px; border: 2px solid var(--g); }
.db-corner.tl { top: -2px; left: -2px; border-right: 0; border-bottom: 0; }
.db-corner.tr { top: -2px; right: -2px; border-left: 0; border-bottom: 0; }
.db-corner.bl { bottom: -2px; left: -2px; border-right: 0; border-top: 0; }
.db-corner.br { bottom: -2px; right: -2px; border-left: 0; border-top: 0; }

/* ---------- ferestre ---------- */
.glass, .desk {
  background: var(--panel); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(61,255,154,.22); border-radius: 16px; overflow: hidden;
  box-shadow: 0 40px 100px rgba(0,0,0,.65), 0 0 0 1px rgba(0,0,0,.5), 0 0 60px rgba(61,255,154,.06), inset 0 1px 0 rgba(255,255,255,.06);
}
.win-bar { height: 38px; display: flex; align-items: center; gap: 7px; padding: 0 14px; border-bottom: 1px solid rgba(61,255,154,.12); background: linear-gradient(180deg, rgba(61,255,154,.06), transparent); font-size: 11.5px; color: var(--mut); letter-spacing: .06em; }
.win-bar i { width: 10px; height: 10px; border-radius: 50%; background: rgba(255,255,255,.14); }
.win-bar i:nth-child(1) { background: #ff5f57aa; } .win-bar i:nth-child(2) { background: #febc2eaa; } .win-bar i:nth-child(3) { background: #28c840aa; }
.win-bar span { margin-left: 10px; }
.win-bar .win-right { margin-left: auto; display: flex; align-items: center; gap: 7px; color: var(--g); }

/* ---------- ICON ---------- */
.desk { position: relative; width: min(720px, 90vw); height: min(440px, 66vh); display: grid; place-items: center; animation: rise .6s cubic-bezier(.2,.9,.3,1) both; }
.desk .win-bar { position: absolute; top: 0; left: 0; right: 0; }
.desk::before { content: ""; position: absolute; inset: 0; background: radial-gradient(50% 50% at 50% 50%, rgba(61,255,154,.10), transparent 70%); }
.icon-wrap { position: relative; display: grid; place-items: center; }
.dw-icon { width: 104px; height: 104px; border-radius: 26px; display: grid; place-items: center; color: var(--g);
  background: linear-gradient(160deg, rgba(61,255,154,.18), rgba(3,18,12,.9) 60%);
  border: 1px solid var(--gl);
  box-shadow: 0 0 0 0 rgba(61,255,154,.4), 0 18px 40px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.12); }
.dw-icon svg { filter: drop-shadow(0 0 10px rgba(61,255,154,.7)); }
.dw-icon.pulse { animation: pulse 1.5s infinite; }
@keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(61,255,154,.4), 0 18px 40px rgba(0,0,0,.5); } 75%,100% { box-shadow: 0 0 0 26px rgba(61,255,154,0), 0 18px 40px rgba(0,0,0,.5); } }
.dw-name { position: absolute; top: calc(100% + 14px); font-size: 12px; letter-spacing: .12em; color: var(--ink); text-transform: uppercase; white-space: nowrap; }
.taskbar { position: absolute; left: 0; right: 0; bottom: 0; height: 34px; display: flex; align-items: center; gap: 8px; padding: 0 16px; font-size: 11px; color: var(--mut); letter-spacing: .1em; border-top: 1px solid rgba(61,255,154,.12); background: rgba(0,0,0,.28); }
.tb-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--g); box-shadow: 0 0 8px var(--g); }
.tb-right { margin-left: auto; }

.fake-cursor { position: absolute; width: 20px; height: 26px; z-index: 5; left: 50%; top: 50%;
  background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 26'><path d='M2 1v20l5.2-4.8 3.6 8 3-1.4-3.6-7.8H18z' fill='white' stroke='black' stroke-width='1.4' stroke-linejoin='round'/></svg>") no-repeat center / contain;
  filter: drop-shadow(0 0 8px rgba(61,255,154,.55));
  animation: moveCursor .8s cubic-bezier(.45,.05,.3,1) .1s forwards, click .22s ease .93s forwards; }
@keyframes moveCursor { 0% { left: 6%; top: 16%; transform: translate(-4px,-4px) scale(.96); } 100% { left: 50%; top: 50%; transform: translate(-4px,-4px) scale(1); } }
@keyframes click { 0% { transform: translate(-4px,-4px) scale(1); } 50% { transform: translate(-4px,-4px) scale(.86); } 100% { transform: translate(-4px,-4px) scale(1); } }
@keyframes rise { from { opacity: 0; transform: translateY(14px) scale(.98); } to { opacity: 1; transform: none; } }

/* ---------- CODE ---------- */
.stage-code { width: 100%; height: 100%; overflow: hidden; background: transparent; }
.code-wrap { position: absolute; left: 0; right: 0; top: 90px; display: flex; flex-direction: column; padding-left: min(8vw, 100px); will-change: transform; }
.code-line { color: #8ff0b8; opacity: .8; font: 12px/16px ui-monospace, "JetBrains Mono", SFMono-Regular, Menlo, Consolas, monospace; text-shadow: 0 0 6px rgba(61,255,154,.35); white-space: pre; }
.code-line.hidden-line { opacity: .6; }
.hl-code-comment { opacity: .45; }
.hl-phrase { font-weight: 800; font-size: 12.5px; color: #c9ffe3; letter-spacing: .3px; text-shadow: 0 0 8px rgba(61,255,154,.5); }
.code-mask { position: absolute; inset: 0; pointer-events: none; z-index: 2;
  background: linear-gradient(to bottom, #010806 0, rgba(1,8,6,0) 22%, rgba(1,8,6,0) 70%, #010806 100%); }
.scan-sheen { position: absolute; left: 0; right: 0; height: 160px; z-index: 3; pointer-events: none;
  background: linear-gradient(to bottom, transparent, rgba(61,255,154,.10), transparent); animation: sweep 2.6s linear infinite; }
@keyframes sweep { from { top: -160px; } to { top: 100%; } }
.code-progress { position: absolute; left: 50%; bottom: 52px; width: min(360px, 70vw); transform: translateX(-50%); z-index: 6; text-align: center; }
.code-progress .lbl { font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: var(--mut); margin-bottom: 10px; }
.code-progress .rail { height: 3px; border-radius: 3px; background: rgba(255,255,255,.09); overflow: hidden; }
.code-progress .fill { height: 100%; width: 0; background: linear-gradient(90deg, var(--g2), var(--g)); box-shadow: 0 0 12px var(--g); animation: fillBar linear forwards; }
@keyframes fillBar { to { width: 100%; } }

/* ---------- LOGIN ---------- */
.login-shell { width: min(460px, 92vw); animation: rise .5s cubic-bezier(.2,.9,.3,1) both; transition: border-color .4s, box-shadow .4s; }
.login-shell.granted { border-color: rgba(61,255,154,.7); box-shadow: 0 40px 100px rgba(0,0,0,.65), 0 0 90px rgba(61,255,154,.28), inset 0 1px 0 rgba(255,255,255,.08); }
.login-body { padding: 22px 22px 20px; }
.brand { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
.brand-mark { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; color: var(--g); background: rgba(61,255,154,.08); border: 1px solid var(--gl); box-shadow: 0 0 24px rgba(61,255,154,.18); }
.title { font-weight: 700; font-size: 18px; letter-spacing: .02em; }
.sub { font-size: 11px; color: var(--mut); letter-spacing: .08em; margin-top: 3px; }
.lbl { font-size: 10.5px; letter-spacing: .2em; color: var(--mut); margin: 14px 0 7px; }
.input { height: 46px; border-radius: 10px; display: flex; align-items: center; gap: 10px; padding: 0 14px; font-size: 15px; letter-spacing: .04em; color: var(--ink); background: rgba(0,0,0,.35); border: 1px solid rgba(61,255,154,.2); overflow: hidden; }
.prompt { color: var(--g); opacity: .8; }
.dots { letter-spacing: .22em; }
.caret { width: 9px; height: 19px; border-radius: 2px; background: var(--g); box-shadow: 0 0 10px var(--g); animation: caretBlink .6s step-end infinite; }
@keyframes caretBlink { 50% { opacity: 0; } }
.btn-sheen { margin-top: 20px; width: 100%; height: 48px; border-radius: 10px; border: 0; cursor: pointer; position: relative; overflow: hidden; font-weight: 800; letter-spacing: .24em; text-transform: uppercase; font-size: 12.5px; color: #02140c; background: linear-gradient(135deg, var(--g), var(--g2)); box-shadow: 0 10px 30px rgba(61,255,154,.25); }
.btn-sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,.55) 50%, transparent 70%); transform: translateX(-120%); animation: sheen 2.4s ease-in-out infinite; }
@keyframes sheen { 60%,100% { transform: translateX(120%); } }
.lvl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 18px; }
.lvl span { height: 3px; border-radius: 3px; background: rgba(255,255,255,.09); transition: background .3s, box-shadow .3s; }
.lvl span.on { background: var(--g); box-shadow: 0 0 10px var(--g); }
.status { margin-top: 10px; font-size: 12px; color: var(--mut); letter-spacing: .08em; min-height: 18px; }
.status.ok { color: var(--g); text-shadow: 0 0 12px rgba(61,255,154,.5); }

/* ---------- GRID ---------- */
.grid-wrap { position: relative; width: min(940px, 94vw); height: min(620px, 82vh); display: flex; flex-direction: column; animation: rise .55s cubic-bezier(.2,.9,.3,1) both; }
.grid-pad { flex: 1; min-height: 0; padding: 18px 20px 20px; display: flex; flex-direction: column; }
.grid-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14px; }
.grid-title { font-weight: 700; font-size: 18px; letter-spacing: .02em; }
.crumbs { font-size: 11.5px; color: var(--mut); letter-spacing: .04em; } .crumbs b { color: var(--g); font-weight: 600; }
.grid { flex: 1; min-height: 0; }
.grid-3x3 { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr); gap: 14px; }
.tile { position: relative; border-radius: 14px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  background: linear-gradient(180deg, rgba(61,255,154,.045), rgba(0,0,0,.25)); border: 1px solid rgba(61,255,154,.13);
  transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease, background .2s ease; overflow: hidden; color: var(--g); }
.tile::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(90% 80% at 50% 0%, rgba(61,255,154,.18), transparent 65%); opacity: 0; transition: opacity .2s; }
.tile.hover::after, .tile.active::after { opacity: 1; }
.tile.hover { border-color: rgba(61,255,154,.55); transform: translateY(-2px); box-shadow: 0 16px 36px rgba(0,0,0,.5), 0 0 28px rgba(61,255,154,.14); }
.tile.active, .tile.clicked { border-color: var(--g); transform: scale(.98); box-shadow: 0 0 0 1px var(--g), 0 0 50px rgba(61,255,154,.4); background: linear-gradient(180deg, rgba(61,255,154,.16), rgba(0,0,0,.25)); }
.t-idx { position: absolute; top: 9px; left: 12px; font-size: 10px; letter-spacing: .14em; color: var(--mut); opacity: .7; }
.t-corner { position: absolute; width: 10px; height: 10px; border: 1.5px solid var(--g); opacity: 0; transition: opacity .2s; }
.t-corner.tl { top: 7px; right: 8px; border-left: 0; border-bottom: 0; } .t-corner.br { bottom: 7px; left: 8px; border-right: 0; border-top: 0; }
.tile.hover .t-corner, .tile.active .t-corner { opacity: 1; }
.icon { width: min(78px, 16vmin); height: min(64px, 13vmin); filter: drop-shadow(0 6px 14px rgba(61,255,154,.28)); transition: transform .2s; }
.tile.hover .icon { transform: scale(1.08); }
.folder-label { max-width: 90%; font-size: 12px; letter-spacing: .04em; color: var(--ink); opacity: .92; text-align: center; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
.cursor.press { scale: .8; }
.ripple { position: absolute; width: 10px; height: 10px; border-radius: 50%; z-index: 4; transform: translate(-50%, -50%) scale(.4); background: radial-gradient(circle, rgba(61,255,154,.55) 0%, rgba(61,255,154,0) 70%); animation: ripple .65s ease-out forwards; pointer-events: none; }
@keyframes ripple { to { transform: translate(-50%, -50%) scale(10); opacity: 0; } }
.cursor { position: absolute; z-index: 6; width: 20px; height: 26px; left: 0; top: 0; transform: translate(-9999px, -9999px); pointer-events: none; will-change: transform; transform-origin: 2px 1px; transition: scale .12s ease;
  background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 26'><path d='M2 1v20l5.2-4.8 3.6 8 3-1.4-3.6-7.8H18z' fill='white' stroke='black' stroke-width='1.4' stroke-linejoin='round'/></svg>") no-repeat center / contain;
  filter: drop-shadow(0 0 8px rgba(61,255,154,.5)); }

/* ---------- gate + flash ---------- */
.gate { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; }
.gate-orb { width: 108px; height: 108px; border-radius: 28px; display: grid; place-items: center; color: var(--g);
  background: linear-gradient(160deg, rgba(61,255,154,.18), rgba(3,18,12,.9) 60%); border: 1px solid var(--gl);
  box-shadow: 0 0 0 0 rgba(61,255,154,.4), 0 18px 40px rgba(0,0,0,.5); animation: pulse 1.8s infinite; }
.gate-orb svg { filter: drop-shadow(0 0 12px rgba(61,255,154,.8)); }
.gate-title { font-size: 13px; letter-spacing: .32em; text-transform: uppercase; color: var(--ink); }
.gate-btn { margin-top: 6px; height: 48px; padding: 0 28px; border-radius: 12px; border: 1px solid var(--gl); cursor: pointer;
  background: rgba(61,255,154,.08); color: var(--g); font-weight: 700; letter-spacing: .2em; text-transform: uppercase; font-size: 12.5px;
  box-shadow: 0 0 40px rgba(61,255,154,.12), inset 0 1px 0 rgba(255,255,255,.08); transition: background .2s, transform .15s, box-shadow .2s; }
.gate-btn:hover { background: rgba(61,255,154,.16); transform: translateY(-1px); box-shadow: 0 0 56px rgba(61,255,154,.25); }
.gate-hint { font-size: 11.5px; letter-spacing: .1em; color: var(--ink); display: flex; gap: 8px; align-items: center; }
.flash { position: absolute; inset: 0; z-index: 8; pointer-events: none;
  background: radial-gradient(60% 50% at 50% 50%, rgba(61,255,154,.28), transparent 70%); animation: flashOut .55s ease-out both; }
@keyframes flashOut { from { opacity: 1; } to { opacity: 0; } }

@media (max-width: 560px) {
  .crumbs { display: none; } .grid-3x3 { gap: 8px; } .folder-label { font-size: 10px; } .hud-bc .step { width: 34px; }
  .db-text { font-size: 16px; letter-spacing: .35em; }
}
@media (prefers-reduced-motion: reduce) {
  .dw-root *, .dw-root *::before, .dw-root *::after { animation: none !important; transition: none !important; }
}
`;
