"use client";

import { useEffect, useState } from "react";

export default function LoadingScreen() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <main className="loading-screen" role="status" aria-live="polite" aria-label="Loading workspace">
      <video autoPlay loop muted playsInline preload="auto" aria-hidden="true">
        <source src="/intro.webm" type="video/webm" />
      </video>
      <span>Loading workspace…</span>
    </main>
  );
}
