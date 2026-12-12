/**
 * Skip the skink, Exit Value's mascot. Skinks drop their tail to escape a predator,
 * which is the whole idea of the app: know your exit before you need it.
 *
 * chill: exits are wide open · nervous: exits are narrowing · escaping: trapped, tail dropped, running.
 */
export type Mood = "chill" | "nervous" | "escaping";

const INK = "#0F2A1F";

export function Skip({ mood = "chill", size = 160, className = "" }: { mood?: Mood; size?: number; className?: string }) {
  const id = `skip-${mood}`;
  const dropped = mood === "escaping";
  const stroke = { stroke: INK, strokeWidth: 3.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

  return (
    <svg
      viewBox="0 0 240 140"
      width={size}
      height={(size * 140) / 240}
      className={className}
      role="img"
      aria-label={mood === "chill" ? "Skip the skink, relaxed" : mood === "nervous" ? "Skip the skink, nervous" : "Skip the skink, running with the tail dropped"}
    >
      <defs>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="0.6" stopColor="#4F8DF7" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>

      {/* ground shadow */}
      <ellipse cx="132" cy="122" rx={dropped ? 70 : 82} ry="6" fill={INK} opacity=".12" />

      {/* tail: attached, or dropped behind and wriggling */}
      <g transform={dropped ? "translate(-26 10) rotate(-14 70 96)" : undefined}>
        <path
          d="M86 88 C 62 86, 42 94, 28 106 C 20 113, 12 116, 4 114 C 14 108, 22 100, 34 90 C 48 79, 66 74, 90 74 Z"
          fill="#B48CFF"
          {...stroke}
        />
        <path d="M74 81 l4 6 M58 85 l4 6 M42 93 l4 6" stroke="#7F4FE8" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      {dropped && (
        <g className="tail-ticks" stroke={INK} strokeWidth="2.6" strokeLinecap="round">
          <path d="M56 70 l-8 -4" />
          <path d="M52 82 l-9 0" />
          <path d="M58 60 l-6 -6" />
        </g>
      )}
      {dropped && <path d="M90 76 q-7 5 0 12" stroke="#14F195" strokeWidth="4" fill="none" strokeLinecap="round" />}

      {/* far legs */}
      <g fill="#6D3FD6" {...stroke}>
        <path d={dropped ? "M104 96 q-14 8 -22 22 l10 2 q8 -10 18 -16 z" : "M104 96 q-6 12 -14 22 l10 2 q8 -10 12 -20 z"} />
        <path d={dropped ? "M156 96 q14 4 26 16 l-8 6 q-10 -8 -22 -12 z" : "M156 96 q6 12 2 22 l10 0 q4 -12 -2 -24 z"} />
      </g>

      {/* body */}
      <path d="M86 74 C 100 62, 150 58, 176 70 C 186 76, 184 96, 172 100 C 148 108, 104 106, 88 98 C 78 92, 78 80, 86 74 Z" fill={`url(#${id}-b)`} {...stroke} />
      {/* back stripes */}
      <path d="M100 72 C 120 66, 148 65, 168 70" stroke="#fff" strokeOpacity=".7" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M98 80 C 120 75, 150 74, 172 78" stroke="#fff" strokeOpacity=".35" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* belly */}
      <path d="M100 99 C 124 105, 152 104, 170 98" stroke="#E6FFF3" strokeOpacity=".8" strokeWidth="3" fill="none" strokeLinecap="round" />

      {/* near legs with toes */}
      <g fill="#A97BFF" {...stroke}>
        <path d={dropped ? "M112 100 q-4 14 -20 22 l2 7 q18 -6 26 -24 z" : "M112 100 q-2 12 -8 20 l10 4 q6 -10 8 -22 z"} />
        <path d={dropped ? "M164 98 q14 10 30 10 l0 8 q-20 0 -36 -12 z" : "M164 98 q4 12 12 18 l6 -6 q-8 -6 -10 -14 z"} />
      </g>

      {/* head */}
      <path d="M170 64 C 184 48, 220 48, 230 64 C 236 74, 226 86, 210 88 C 192 90, 174 86, 168 78 C 164 72, 166 68, 170 64 Z" fill="#14F195" {...stroke} />
      <path d="M190 84 C 202 86, 218 84, 226 76" stroke="#0FA36A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="184" cy="76" r="4.5" fill="#9945FF" opacity=".3" />

      {/* eye */}
      <circle cx="202" cy="62" r={mood === "chill" ? 9 : 11} fill="#fff" {...stroke} />
      <circle cx={mood === "nervous" ? 198 : mood === "escaping" ? 207 : 204} cy={mood === "nervous" ? 64 : 62} r={mood === "escaping" ? 3.4 : 4.6} fill={INK} />
      <circle cx={mood === "nervous" ? 196.5 : 205.5} cy="60" r="1.4" fill="#fff" />
      {mood === "chill" && <path d="M192 54 q10 -6 20 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />}
      {mood === "nervous" && <path d="M192 48 l18 4" stroke={INK} strokeWidth="3" strokeLinecap="round" />}

      {/* mouth */}
      {mood === "chill" && <path d="M212 76 q8 6 15 -2" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />}
      {mood === "nervous" && <path d="M212 78 q4 -3 7 0 q4 3 7 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />}
      {mood === "escaping" && <ellipse cx="220" cy="77" rx="4.5" ry="5.5" fill={INK} />}

      {/* sweat */}
      {mood !== "chill" && <path d="M178 44 q-6 9 0 13 q6 -4 0 -13 z" fill="#7FD8FF" stroke={INK} strokeWidth="2" />}
      {mood === "escaping" && <path d="M232 52 l6 -4 M234 60 l7 0" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />}
    </svg>
  );
}

export function moodFor(haircut: number): Mood {
  if (haircut >= 0.5) return "escaping";
  if (haircut >= 0.05) return "nervous";
  return "chill";
}
