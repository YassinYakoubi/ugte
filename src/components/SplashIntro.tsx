"use client";
import { useState, useEffect } from "react";
import Image from "next/image";

export default function SplashIntro() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    // Fade in for 2 seconds, then start fading out
    const timer1 = setTimeout(() => {
      setFading(true);
    }, 2000);

    const timer2 = setTimeout(() => {
      setVisible(false);
    }, 2800);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center bg-[var(--background,#0a0c10)] transition-opacity duration-800 ${fading ? "opacity-0 pointer-events-none" : "opacity-100"}`}>
      <div className="flex flex-col items-center gap-4">
        <Image src="/logo.png" alt="UGTE Logo" width={110} height={110} className="rounded-3xl object-cover shadow-2xl animate-fade-in" priority />
        <div className="text-2xl font-bold tracking-wider text-white">
          UGTE<span className="text-amber-400">.</span>
        </div>
      </div>
    </div>
  );
}
