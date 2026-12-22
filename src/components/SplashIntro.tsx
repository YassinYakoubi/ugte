"use client";
import { useState, useEffect, useRef, useCallback } from "react";

export default function SplashIntro() {
  const [visible, setVisible] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dismissedRef = useRef(false);
  const failsafeRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (failsafeRef.current !== null) window.clearTimeout(failsafeRef.current);
    videoRef.current?.pause();
    setVisible(false);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    // Safari's legacy inline-playback attribute is still needed on some iOS versions.
    video?.setAttribute("webkit-playsinline", "");
    failsafeRef.current = window.setTimeout(dismiss, 12000);
    if (video) {
      video.play().catch(() => {
        dismiss();
      });
    }

    return () => {
      if (failsafeRef.current !== null) window.clearTimeout(failsafeRef.current);
    };
  }, [dismiss]);

  function handleTimeUpdate() {
    const video = videoRef.current;
    if (video && Number.isFinite(video.duration) && video.duration > 0 && video.currentTime >= video.duration - 0.2) {
      dismiss();
    }
  }

  if (!visible) return null;

  return (
    <div onClick={dismiss} className="fixed inset-0 z-50 flex items-center justify-center bg-black">
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        preload="auto"
        controls={false}
        disablePictureInPicture
        className="w-full h-full object-contain md:w-[50vw] md:h-auto md:max-h-[80vh]"
        onEnded={dismiss}
        onError={dismiss}
        onStalled={dismiss}
        onTimeUpdate={handleTimeUpdate}
      >
        <source src="/intro.mp4" type="video/mp4" />
        <source src="/intro.webm" type="video/webm" />
      </video>
    </div>
  );
}
