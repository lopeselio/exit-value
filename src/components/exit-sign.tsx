/**
 * Brand marks: an emergency-exit pictogram where the runner is Skip the skink,
 * bolting through the door with the dropped tail left behind.
 */
export function Pictogram({ size = 48, color = "#fff", className = "" }: { size?: number; color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 80" width={size} height={(size * 80) / 120} className={className} aria-hidden="true">
      {/* door */}
      <path d="M84 74 V8 H112 V74" fill="none" stroke={color} strokeWidth="7" strokeLinejoin="round" />
      {/* skink: head, body, running legs */}
      <circle cx="70" cy="22" r="8.5" fill={color} />
      <path d="M44 44 L64 28" stroke={color} strokeWidth="13" strokeLinecap="round" />
      <g stroke={color} strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M62 31 L76 38 L82 46" />
        <path d="M58 33 L56 18 L50 12" />
        <path d="M46 44 L52 58 L62 62" />
        <path d="M42 46 L32 56 L30 68" />
      </g>
      {/* dropped tail, with a gap and tick marks */}
      <path d="M30 46 C 20 50, 14 58, 4 60" stroke={color} strokeWidth="6.5" strokeLinecap="round" fill="none" />
      <g stroke={color} strokeWidth="3" strokeLinecap="round">
        <path d="M14 42 l-6 -3" />
        <path d="M10 50 l-7 0" />
      </g>
    </svg>
  );
}

/** Small lockup for the header: green sign tile + wordmark. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative inline-flex h-8 w-11 items-center justify-center overflow-hidden rounded-[5px] bg-sign ring-1 ring-edge">
        <Pictogram size={34} />
        <span className="sol-stripe absolute inset-x-0 bottom-0 h-[3px]" />
      </span>
      {!compact && <span className="font-display text-[19px] font-black leading-none tracking-tight text-ink">Exit Value</span>}
    </span>
  );
}

/** The hero sign. Sizes itself with the viewport (no transforms, so layout never overflows). */
export function ExitSign({ label = "EXIT", className = "" }: { label?: string; className?: string }) {
  return (
    <div
      className={`exit-sign exit-sign-hum relative overflow-hidden rounded-2xl px-5 pb-7 pt-5 sm:px-8 sm:pb-9 sm:pt-7 ${className}`}
      role="img"
      aria-label="Lit exit sign with Skip the skink running out"
    >
      <div className="flex items-center gap-3 sm:gap-6">
        <span className="block w-[84px] sm:w-[150px]">
          <Pictogram size={150} className="h-auto w-full" />
        </span>
        <span className="font-display text-[52px] font-black leading-none tracking-tight text-white sm:text-[88px]">{label}</span>
        <svg viewBox="0 0 60 60" className="size-10 sm:size-16" aria-hidden="true">
          <path d="M8 30 H46 M30 12 L48 30 L30 48" stroke="#fff" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <span className="sol-stripe absolute inset-x-0 bottom-0 h-2" />
    </div>
  );
}
