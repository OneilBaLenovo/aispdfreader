import type { CSSProperties } from 'react';

type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

function TimeEmblem({ period }: { period: TimeOfDay }) {
  if (period === 'morning') {
    return (
      <span
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#FEF3DC] text-[#C26A00] shrink-0 greeting-emblem-pop"
        aria-hidden="true"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 3v2M4.93 7.93l1.41 1.41M19.07 7.93l-1.41 1.41M3 16h18"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            className="greeting-ray-pulse"
          />
          <path
            d="M7 16a5 5 0 0 1 10 0"
            fill="#F59E0B"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path d="M6 19.5h12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" opacity="0.65" />
        </svg>
      </span>
    );
  }

  if (period === 'afternoon') {
    return (
      <span
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#FFF4DC] text-[#B56400] shrink-0 greeting-emblem-pop"
        aria-hidden="true"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="greeting-sun-spin">
          <circle cx="12" cy="12" r="4.2" fill="#F59E0B" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.28 5.28l1.56 1.56M17.16 17.16l1.56 1.56M18.72 5.28l-1.56 1.56M6.84 17.16l-1.56 1.56"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  if (period === 'evening') {
    return (
      <span
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F5ECFA] text-[#5B43A8] shrink-0 greeting-emblem-pop"
        aria-hidden="true"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path
            d="M3 16h18"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M7 16a5 5 0 0 1 10 0"
            fill="#D97706"
            fillOpacity="0.28"
            stroke="#C26A00"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
          <path
            d="M17.2 6.2l.4.95.95.4-.95.4-.4.95-.4-.95-.95-.4.95-.4.4-.95Z"
            fill="#6355C7"
            className="greeting-star-twinkle"
          />
          <path d="M6 19.5h12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" opacity="0.55" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#EEF0F8] text-[#3D4785] shrink-0 greeting-emblem-pop"
      aria-hidden="true"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="greeting-moon-sway">
        <path
          d="M20.2 14.3A8.2 8.2 0 1 1 9.7 3.8a6.4 6.4 0 0 0 10.5 10.5Z"
          fill="#6366F1"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16.5 4.2l.45 1.15 1.15.45-1.15.45-.45 1.15-.45-1.15-1.15-.45 1.15-.45.45-1.15Z"
          fill="#D97706"
          className="greeting-star-twinkle"
        />
        <circle cx="19.6" cy="9.2" r="0.9" fill="#6366F1" className="greeting-star-twinkle-delay" />
      </svg>
    </span>
  );
}

const SPARKLES: { top: string; left: string; color: string; size: number; delay: string }[] = [
  { top: '-6px', left: '12%', color: '#F59E0B', size: 7, delay: '560ms' },
  { top: '-10px', left: '58%', color: '#6355C7', size: 6, delay: '660ms' },
  { top: '2px', left: '99%', color: '#3D4785', size: 8, delay: '740ms' },
  { top: '22px', left: '104%', color: '#F59E0B', size: 5, delay: '820ms' },
];

export function AnimatedGreeting({
  greeting,
  firstName,
  period,
  subtitle,
}: {
  greeting: string;
  firstName: string;
  period: TimeOfDay;
  subtitle: string;
}) {
  const prefixText = `${greeting}, `;
  const prefixChars = Array.from(prefixText);
  const nameChars = Array.from(firstName);
  const baseDelayMs = 60;
  const charStepMs = 26;
  const nameStartMs = baseDelayMs + prefixChars.length * charStepMs + 40;
  const underlineDelayMs = nameStartMs + nameChars.length * 36 + 20;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-3 flex-wrap">
        <TimeEmblem period={period} />
        <h1
          aria-label={`${greeting}, ${firstName}`}
          className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-surface leading-tight"
        >
          <span aria-hidden="true" className="inline">
            {prefixChars.map((ch, idx) => (
              <span
                key={`p-${idx}`}
                className="greeting-char"
                style={
                  {
                    animationDelay: `${baseDelayMs + idx * charStepMs}ms`,
                  } as CSSProperties
                }
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            ))}
          </span>

          <span className="relative inline-block whitespace-nowrap ml-0.5">
            <span aria-hidden="true" className="greeting-name-shimmer inline-flex">
              {nameChars.map((ch, idx) => (
                <span
                  key={`n-${idx}`}
                  className="greeting-name-char"
                  style={
                    {
                      animationDelay: `${nameStartMs + idx * 36}ms`,
                    } as CSSProperties
                  }
                >
                  {ch === ' ' ? '\u00A0' : ch}
                </span>
              ))}
            </span>

            {/* Animated hand-drawn underline flourish */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 12"
              preserveAspectRatio="none"
              className="absolute left-0 -bottom-1 w-full h-[7px] pointer-events-none overflow-visible"
            >
              <path
                d="M2 8.5C28 2.2 76 1.5 118 6.8"
                fill="none"
                stroke="url(#docura-greeting-stroke)"
                strokeWidth="3.2"
                strokeLinecap="round"
                className="greeting-underline-draw"
                style={{ animationDelay: `${underlineDelayMs}ms` }}
              />
              <defs>
                <linearGradient id="docura-greeting-stroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#3D4785" />
                  <stop offset="55%" stopColor="#6355C7" />
                  <stop offset="100%" stopColor="#D97706" />
                </linearGradient>
              </defs>
            </svg>

            {/* Joyful soft sparkle bloom around the name */}
            {SPARKLES.map((s, idx) => (
              <svg
                key={idx}
                aria-hidden="true"
                viewBox="0 0 12 12"
                style={{
                  top: s.top,
                  left: s.left,
                  width: s.size,
                  height: s.size,
                  color: s.color,
                  animationDelay: s.delay,
                }}
                className="absolute pointer-events-none greeting-sparkle-pop"
              >
                <path
                  d="M6 0L7.55 4.45L12 6L7.55 7.55L6 12L4.45 7.55L0 6L4.45 4.45L6 0Z"
                  fill="currentColor"
                />
              </svg>
            ))}
          </span>
        </h1>
      </div>

      <p
        className="font-body text-body-sm lg:text-body-md text-light-on-surface-variant tabular-nums greeting-subtitle-in"
        style={{ animationDelay: `${Math.min(underlineDelayMs + 80, 760)}ms` }}
      >
        {subtitle}
      </p>
    </div>
  );
}
