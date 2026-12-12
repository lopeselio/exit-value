/**
 * Skip the skink: Exit Value's mascot. Skinks drop their tail to escape a predator,
 * which is the whole idea of the app: know your exit before you need it.
 *
 * moods: chill (liquid wallet), nervous (thin), escaping (trapped: the tail is dropped).
 */
export type Mood = "chill" | "nervous" | "escaping";

export function Skip({ mood = "chill", size = 160, className = "" }: { mood?: Mood; size?: number; className?: string }) {
  const id = `skip-${mood}`;
  const dropped = mood === "escaping";
  return (
    <svg
      viewBox="0 0 220 130"
      width={size}
      height={(size * 130) / 220}
      className={className}
      role="img"
      aria-label={`Skip the skink, ${mood}`}
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="0.55" stopColor="#5C8DF6" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
        <linearGradient id={`${id}-tail`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="1" stopColor="#C9A6FF" />
        </linearGradient>
      </defs>

      {/* tail: attached, or dropped and wriggling behind */}
      <g transform={dropped ? "translate(-14 14) rotate(-12 60 84)" : undefined}>
        <path
          d="M74 72 C 52 70, 34 78, 22 92 C 14 101, 8 104, 2 103 C 10 98, 16 90, 28 80 C 40 70, 56 64, 76 63 Z"
          fill={`url(#${id}-tail)`}
        />
        <path d="M66 68 C 50 69, 38 76, 26 88" stroke="#fff" strokeOpacity=".35" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
      {dropped && (
        <g stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" opacity=".8">
          <path d="M70 92 l6 4" />
          <path d="M68 100 l7 2" />
          <path d="M66 84 l7 5" />
        </g>
      )}
      {dropped && <path d="M76 64 q-6 4 0 9" stroke="#14F195" strokeWidth="3" fill="none" strokeLinecap="round" />}

      {/* legs */}
      <g fill="#7B4FE0">
        <ellipse cx="92" cy="86" rx="7" ry="11" transform="rotate(25 92 86)" />
        <ellipse cx="136" cy="86" rx="7" ry="11" transform="rotate(-25 136 86)" />
      </g>

      {/* body */}
      <ellipse cx="114" cy="70" rx="44" ry="19" fill={`url(#${id}-body)`} />
      <path d="M76 66 C 96 58, 128 57, 152 63" stroke="#fff" strokeOpacity=".45" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M80 75 C 100 70, 126 70, 150 73" stroke="#0B0A12" strokeOpacity=".18" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* near legs */}
      <g fill="#A46BFF">
        <ellipse cx="100" cy="88" rx="7" ry="12" transform="rotate(-20 100 88)" />
        <ellipse cx="144" cy="88" rx="7" ry="12" transform="rotate(20 144 88)" />
      </g>

      {/* head */}
      <ellipse cx="168" cy="60" rx="27" ry="20" fill="#14F195" />
      <ellipse cx="174" cy="68" rx="18" ry="8" fill="#B8F7D8" />
      {/* cheek */}
      <circle cx="160" cy="70" r="4" fill="#9945FF" opacity=".35" />

      {/* eye */}
      <circle cx="172" cy="52" r={mood === "chill" ? 8 : 9.5} fill="#fff" />
      <circle
        cx={mood === "nervous" ? 168 : mood === "escaping" ? 177 : 174}
        cy={mood === "nervous" ? 54 : 52}
        r={mood === "escaping" ? 3 : 4}
        fill="#0B0A12"
      />
      {mood === "chill" && <path d="M163 47 q9 -5 18 0" stroke="#0B0A12" strokeWidth="2.5" fill="none" strokeLinecap="round" />}

      {/* mouth */}
      {mood === "chill" && <path d="M178 66 q8 6 14 -1" stroke="#0B0A12" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
      {mood === "nervous" && <path d="M178 68 q4 -3 7 0 q4 3 7 0" stroke="#0B0A12" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
      {mood === "escaping" && <ellipse cx="186" cy="67" rx="4" ry="5" fill="#0B0A12" />}

      {/* sweat drop when worried */}
      {mood !== "chill" && <path d="M150 38 q-5 8 0 11 q5 -3 0 -11 z" fill="#7FD8FF" />}
    </svg>
  );
}

export function moodFor(haircut: number): Mood {
  if (haircut >= 0.5) return "escaping";
  if (haircut >= 0.05) return "nervous";
  return "chill";
}
