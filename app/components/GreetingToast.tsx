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
    return () => window.clearTimeout(id);
  }, [duration]);

  if (!show) return null;

  return (
    <div style={outer}>
      <style>{css.split("__DUR__").join(`${duration}ms`)}</style>
      <div className="gt-card" role="status">
        <div className="gt-avatar">¥</div>
        <div>
          <div className="gt-line1">Hello, {name}</div>
          <div className="gt-line2">{sub}</div>
        </div>
        <span className="gt-bar" />
      </div>
    </div>
  );
}

const outer: React.CSSProperties = {
  position: "fixed",
  top: 18,
  right: 18,
  zIndex: 60000,
  pointerEvents: "none",
};

const css = `
.gt-card {
  position: relative; overflow: hidden; display: flex; align-items: center; gap: 12px;
  min-width: 260px; padding: 12px 16px 14px 12px; border-radius: 16px;
  background: rgba(10,16,32,.72); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255,255,255,.10);
  box-shadow: 0 18px 44px rgba(0,0,0,.5), 0 0 40px rgba(52,224,161,.10), inset 0 1px 0 rgba(255,255,255,.08);
  animation: gtIn .5s cubic-bezier(.2,.9,.3,1.1) both, gtOut .4s ease-in calc(__DUR__ - 420ms) forwards;
}
.gt-avatar {
  width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center;
  font-weight: 900; font-size: 18px; color: #02150e;
  background: linear-gradient(145deg, #6dffc6, #34e0a1 55%, #1fb583);
  box-shadow: 0 8px 20px rgba(52,224,161,.3), inset 0 1px 0 rgba(255,255,255,.5);
}
.gt-line1 { color: #e8f1ff; font-weight: 700; font-size: 15px; letter-spacing: .01em; }
.gt-line2 { color: #8ea3bf; font-size: 12px; margin-top: 2px; letter-spacing: .06em; text-transform: uppercase; }
.gt-bar { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; transform-origin: left; background: linear-gradient(90deg, #34e0a1, #38bdf8); animation: gtBar __DUR__ linear forwards; }
@keyframes gtIn { from { transform: translateX(28px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes gtOut { to { transform: translateX(28px); opacity: 0; } }
@keyframes gtBar { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@media (prefers-reduced-motion: reduce) { .gt-card, .gt-bar { animation: none !important; } }
`;
