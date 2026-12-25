/** Emblem kotak K KaryaKita. `active` menyalakan kilau emerald–amber saat AI bekerja. */
export function AiMark({ size = 28, active = false }: { size?: number; active?: boolean }) {
  return (
    <span aria-hidden data-active={active} className="ai-mark inline-block shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} fill="#FFFFFF" className="ai-mark-k">
        <path d="M19 19 H34 V38 L19 54 Z" />
        <path d="M60.5 19 H81 L24.5 81 H19 V65 Z" />
        <path d="M57.5 55 L47.5 66.5 L60.5 81 H81 Z" />
      </svg>
    </span>
  );
}
