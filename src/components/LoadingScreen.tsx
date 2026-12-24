export default function LoadingScreen() {
  return (
    <main className="loading-screen" role="status" aria-live="polite" aria-label="Loading workspace">
      <video autoPlay loop muted playsInline preload="auto" aria-hidden="true">
        <source src="/intro.webm" type="video/webm" />
      </video>
      <span>Loading workspace…</span>
    </main>
  );
}
