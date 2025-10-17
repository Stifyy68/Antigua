"use client";

import React, { useEffect, useRef, useState } from "react";

type IntroLoginProps = {
  username?: string;            // default: "Stifyy Wade"
  greetName?: string;           // default: "Mr Stifyy"
  showOnce?: boolean;           // default: true (localStorage flag)
  onFinish?: () => void;        // called when cinematic ends or skipped
  forcePlay?: boolean;          // override (ex: for debugging)
  storageKey?: string;          // default: "stifyy_intro_seen_v2"
};

type Phase = "idle" | "typingUser" | "typingPass" | "connecting" | "verifying" | "granted" | "done";

export default function IntroLogin({
  username = "Stifyy Wade",
  greetName = "Mr Stifyy",
  showOnce = true,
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

  const timers = useRef<number[]>([]);
  const reduceMotion = typeof window !== "undefined" &&
    "matchMedia" in window &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const cleanup = () => {
    timers.current.forEach((id) => cancelAnimationFrame(id));
    timers.current = [];
  };

  // Skip handler
  const skip = () => {
    cleanup();
    setPhase("done");
    if (showOnce) {
      try { localStorage.setItem(storageKey, "1"); } catch {}
    }
    setActive(false);
    onFinish?.();
  };

  useEffect(() => {
    // One-shot gating
    if (forcePlay) {
      setActive(true);
    } else if (showOnce) {
      try {
        const seen = localStorage.getItem(storageKey) === "1";
        if (seen) {
          // If already seen, finish immediately (no overlay)
          onFinish?.();
          return;
        }
      } catch {}
      setActive(true);
    } else {
      setActive(true);
    }

    // Keyboard skip
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "s" || e.key === "Enter" || e.key === "Escape") {
        skip();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Main cinematic
  useEffect(() => {
    if (!active) return;

    if (reduceMotion) {
      // Minimal path for accessibility
      setTypedUser(username);
      setPassLen(8);
      setStatus("Access Granted");
      const id = window.setTimeout(() => skip(), 250);
      timers.current.push(id as unknown as number);
      return;
    }

    setPhase("typingUser");
    setCaretInUser(true);

    const text = username;
    let i = 0;

    const typeUser = () => {
      if (i < text.length) {
        const jitter = 40 + Math.random() * 60; // 40–100ms
        const id = window.setTimeout(() => {
          // small human-like hiccup (one backspace once)
          if (i === Math.floor(text.length * 0.6) && Math.random() < 0.65) {
            setTypedUser((prev) => prev + text[i]);
            i++;
            const id2 = window.setTimeout(() => {
              setTypedUser((prev) => prev.slice(0, -1));
              const id3 = window.setTimeout(() => {
                setTypedUser((prev) => prev + text[i - 1]);
                typeUser();
              }, 70);
              timers.current.push(id3 as unknown as number);
            }, 80);
            timers.current.push(id2 as unknown as number);
          } else {
            setTypedUser((prev) => prev + text[i]);
            i++;
            typeUser();
          }
        }, jitter);
        timers.current.push(id as unknown as number);
      } else {
        // Move to password
        setPhase("typingPass");
        setCaretInUser(false);
        let p = 0;
        const total = 10 + Math.floor(Math.random() * 4); // 10–13 bullets
        const typePass = () => {
          if (p < total) {
            const id = window.setTimeout(() => {
              setPassLen(p + 1);
              p++;
              typePass();
            }, 30 + Math.random() * 30);
            timers.current.push(id as unknown as number);
          } else {
            // Connecting / Verifying / Granted
            setPhase("connecting");
            setStatus("Connecting…");
            const idA = window.setTimeout(() => {
              setPhase("verifying");
              setStatus("Verifying…");
              const idB = window.setTimeout(() => {
                setPhase("granted");
                setStatus("Access Granted");
                const idC = window.setTimeout(() => {
                  setPhase("done");
                  if (showOnce) {
                    try { localStorage.setItem(storageKey, "1"); } catch {}
                  }
                  setActive(false);
                  onFinish?.();
                }, 600);
                timers.current.push(idC as unknown as number);
              }, 340);
              timers.current.push(idB as unknown as number);
            }, 360);
            timers.current.push(idA as unknown as number);
          }
        };
        typePass();
      }
    };

    typeUser();

    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auto Login Cinematic"
      onClick={skip}
      style={styles.backdrop}
    >
      {/* Inline CSS (scoped via unique class names) */}
      <style>{css}</style>

      <div style={styles.hud}>
        <span style={{ opacity: 0.9 }}>Init boot · build 1.0.3 · europe-west4</span>
        <span style={{ opacity: 0.6 }}>· Press S to skip</span>
      </div>

      <div style={styles.shell} className="intro-card gradient-line">
        <div style={styles.headerRow}>
          <div style={styles.logo}>¥</div>
          <div style={styles.title}>Stifyy Core Node</div>
        </div>

        <div style={{ height: 10 }} />

        <label style={styles.label}>Utilizator</label>
        <div style={styles.inputShell}>
          <span style={styles.inputText} className="mono">
            {typedUser}
          </span>
          {caretInUser && <span className="caret" />}
        </div>

        <div style={{ height: 10 }} />

        <label style={styles.label}>Parolă</label>
        <div style={styles.inputShell}>
          <span style={styles.inputText} className="mono">
            {passLen > 0 ? "•".repeat(passLen) : ""}
          </span>
          {!caretInUser && <span className="caret" />}
        </div>

        <div style={{ height: 14 }} />

        <button type="button" style={styles.loginBtn} className="btn-sheen">
          Log In
        </button>

        <div style={{ height: 12 }} />

        <div aria-live="polite" className={`status ${phase === "granted" ? "granted" : ""}`}>
          {status}
        </div>

        {phase === "granted" && <div className="scanline">Access Granted</div>}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background:
      "radial-gradient(80% 60% at 20% 10%, rgba(99,102,241,0.22), transparent 60%), radial-gradient(80% 60% at 80% 90%, rgba(14,165,233,0.18), transparent 60%), rgba(2,6,23,0.92)",
    zIndex: 9999,
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
  },
  hud: {
    position: "fixed",
    top: 12,
    left: 12,
    fontSize: 12,
    color: "#9fb3c8",
    display: "flex",
    gap: 8,
    userSelect: "none",
    pointerEvents: "none",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
  shell: {
    width: 440,
    maxWidth: "92vw",
    background: "rgba(7,16,41,0.88)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 14,
    padding: 16,
    boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
    backdropFilter: "blur(6px)",
    position: "relative",
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    background: "#10b981",
    display: "grid",
    placeItems: "center",
    color: "#012018",
    fontWeight: 900,
    boxShadow: "0 8px 20px rgba(16,185,129,0.25), inset 0 1px 0 rgba(255,255,255,0.25)",
  },
  title: {
    fontWeight: 800,
    color: "#cfe9df",
    fontSize: 18,
    letterSpacing: 0.3,
  },
  label: {
    color: "#cbd5e1",
    fontSize: 12,
    userSelect: "none",
  },
  inputShell: {
    height: 40,
    borderRadius: 10,
    background: "#0b1734",
    border: "1px solid rgba(255,255,255,0.08)",
    display: "flex",
    alignItems: "center",
    padding: "0 12px",
    position: "relative",
    overflow: "hidden",
  },
  inputText: {
    color: "#e6edf3",
    fontSize: 14,
    letterSpacing: 0.1,
  },
  loginBtn: {
    height: 42,
    width: "100%",
    borderRadius: 10,
    background: "linear-gradient(135deg, #0ea5a4, #22c55e, #6366f1)",
    border: "0",
    color: "white",
    fontWeight: 800,
    letterSpacing: 0.4,
    cursor: "pointer",
    boxShadow: "0 8px 22px rgba(0,0,0,0.35)",
  },
};

const css = `
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; }

  .caret {
    width: 10px; height: 18px; margin-left: 6px; border-radius: 2px;
    background: linear-gradient(180deg, rgba(99,102,241,0.9), rgba(14,165,233,0.9));
    filter: drop-shadow(0 0 6px rgba(14,165,233,0.6));
    animation: caretBlink 0.55s step-end infinite;
  }
  @keyframes caretBlink { 50% { opacity: 0; } }

  .gradient-line::before {
    content: ""; position: absolute; inset: 0;
    border-radius: 14px; padding: 1px;
    background: linear-gradient(135deg, rgba(99,102,241,0.35), rgba(20,184,166,0.35), rgba(14,165,233,0.35));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor; mask-composite: exclude;
    pointer-events: none;
  }

  .btn-sheen { position: relative; overflow: hidden; }
  .btn-sheen::after {
    content:""; position:absolute; inset:0;
    background: linear-gradient(120deg, rgba(255,255,255,0.18), transparent 40%, rgba(255,255,255,0.18) 60%, transparent 100%);
    background-size: 200% 100%; transform: translateX(-30%);
    opacity: 0; transition: opacity .2s ease, transform .6s ease;
    pointer-events:none;
  }
  .btn-sheen:hover::after { opacity: 1; transform: translateX(10%); }

  .status {
    color: #9fb3c8; font-size: 12.5px; user-select: none;
    text-shadow: 0 1px 0 rgba(0,0,0,0.4);
  }
  .status.granted {
    color: #34d399;
    text-shadow: 0 0 10px rgba(52,211,153,0.35), 0 0 2px rgba(0,0,0,0.4);
  }

  .scanline {
    position: absolute; inset: 10px; border-radius: 10px;
    display: grid; place-items: center; font-weight: 900; letter-spacing: 1px;
    color: #d9ffe9; text-shadow:
      0 0 12px rgba(34,197,94,0.6),
      -1px 0 rgba(34,197,94,0.4),
      1px 0 rgba(14,165,233,0.4);
    mix-blend-mode: screen;
    pointer-events: none;
    animation: grantedPop .35s ease-out both;
  }
  @keyframes grantedPop {
    from { transform: scale(0.98); opacity: 0; filter: blur(2px) saturate(1.15); }
    to   { transform: scale(1);    opacity: 1; filter: blur(0)   saturate(1); }
  }
`;
