export default function Loader() {
  return (
    <div
      className="flex h-full items-center justify-center pt-8"
      role="status"
      aria-label="Loading"
    >
      <span className="relative block size-10" aria-hidden="true">
        <span className="absolute inset-0 rounded-full border border-primary/30 motion-safe:animate-ping" />
        <span className="absolute inset-1 rounded-full border border-primary/70" />
        <span className="absolute inset-3 rounded-full bg-primary/90 shadow-[0_0_12px_rgba(245,169,127,0.45)] motion-safe:animate-pulse" />
      </span>
    </div>
  );
}
