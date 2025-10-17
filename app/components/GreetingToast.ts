"use client";

import React, { useEffect, useState } from "react";

export default function GreetingToast({
  name = "Mr Stifyy",
  sub = "Welcome Back",
  duration = 3200,
}: {
  name?: string;
  sub?: string;
  duration?: number;
}) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setShow(false), duration);
    return () => clearTimeout(id);
  }, [duration]);

  if (!show) return null;

  return (
    <div style={outer}>
      <style>{css}</style>
      <div style={card} className="toast">
        <div style={line1}>Hello {name}</div>
        <div style={line2}>{sub}</div>
      </div>
    </div>
  );
}

const outer: React.CSSProperties = {
  position: "fixed",
  top: 18,
  right: 18,
  zIndex: 60_000,
  pointerEvents: "none",
};

const card: React.CSSProperties = {
  background: "linear-gradient(180deg, rgba(11,23,52,0.95), rgba(7,16,41,0.95))",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 12,
  padding: "12px 14px",
  minWidth: 240,
  boxShadow: "0 10px 26px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.04)",
  backdropFilter: "blur(6px)",
};

const line1: React.CSSProperties = {
  color: "#cfe9df",
  fontWeight: 900,
  letterSpacing: 0.3,
  fontSize: 16,
  textShadow: "0 0 10px rgba(52,211,153,0.25)",
};

const line2: React.CSSProperties = {
  color: "#9fb3c8",
  fontWeight: 600,
  marginTop: 2,
  letterSpacing: 0.2,
  fontSize: 13,
};

const css = `
.toast { animation: toastIn .35s ease-out both, toastStay linear 1 both; }
@keyframes toastIn { from { transform: translateY(-8px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
`;
