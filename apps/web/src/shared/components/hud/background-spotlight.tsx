export function BackgroundSpotlight() {
  return (
    <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
      {/* Cyberpunk HUD Grid Overlay */}
      <div className="absolute inset-0 opacity-[0.18] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />
    </div>
  );
}
