import React from 'react';

export type MascotMood = 'wave' | 'happy' | 'think' | 'cheer';

interface FlashBeeMascotProps {
  mood?: MascotMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Bachi — NihongoFlash's original lightning-bee mascot.
 * ("Bachi-bachi" is Japanese onomatopoeia for electric sparks ⚡, and "hachi" means bee!)
 */
export const FlashBeeMascot: React.FC<FlashBeeMascotProps> = ({
  mood = 'wave',
  size = 'md',
  className = '',
}) => {
  const dims =
    size === 'sm' ? 'w-12 h-12' : size === 'lg' ? 'w-28 h-28' : 'w-20 h-20';

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${dims} shrink-0 select-none ${className}`}
      role="img"
      aria-label="Bachi the Flash Bee mascot"
    >
      {/* Cute translucent flutter wings */}
      <ellipse
        cx="30"
        cy="42"
        rx="18"
        ry="11"
        transform="rotate(-28 30 42)"
        fill="#E0F2FE"
        stroke="#18181B"
        strokeWidth="3"
      />
      <ellipse
        cx="90"
        cy="42"
        rx="18"
        ry="11"
        transform="rotate(28 90 42)"
        fill="#E0F2FE"
        stroke="#18181B"
        strokeWidth="3"
      />

      {/* Lightning antennae */}
      <path
        d="M46 31 L40 16 L47 16 L43 7"
        fill="none"
        stroke="#18181B"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M74 31 L80 16 L73 16 L77 7"
        fill="none"
        stroke="#18181B"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="43" cy="7" r="3.5" fill="#FFD21E" stroke="#18181B" strokeWidth="2" />
      <circle cx="77" cy="7" r="3.5" fill="#FFD21E" stroke="#18181B" strokeWidth="2" />

      {/* Plump round bee body */}
      <ellipse
        cx="60"
        cy="68"
        rx="36"
        ry="32"
        fill="#FFD21E"
        stroke="#18181B"
        strokeWidth="4"
      />

      {/* Soft glossy top highlight */}
      <ellipse cx="48" cy="48" rx="14" ry="6" fill="#FFF3A1" opacity="0.7" />

      {/* Bold charcoal stripes on lower body */}
      <path
        d="M27 74 Q60 83 93 74 L91 84 Q60 93 29 84 Z"
        fill="#18181B"
      />
      <path
        d="M36 90 Q60 97 84 90 Q73 99 60 99 Q47 99 36 90 Z"
        fill="#18181B"
      />

      {/* Mini lightning badge on forehead */}
      <path
        d="M62 40 L55 50 L60 50 L57 58 L66 47 L61 47 Z"
        fill="#FFF9C4"
        stroke="#18181B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Expressive eyes */}
      {mood === 'happy' || mood === 'cheer' ? (
        <>
          <path
            d="M40 62 Q45 55 50 62"
            fill="none"
            stroke="#18181B"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M70 62 Q75 55 80 62"
            fill="none"
            stroke="#18181B"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </>
      ) : mood === 'think' ? (
        <>
          <circle cx="45" cy="60" r="5" fill="#18181B" />
          <circle cx="46.5" cy="58" r="1.8" fill="#FFFFFF" />
          <circle cx="75" cy="58" r="5" fill="#18181B" />
          <circle cx="76.5" cy="56" r="1.8" fill="#FFFFFF" />
        </>
      ) : (
        <>
          <circle cx="45" cy="61" r="5.5" fill="#18181B" />
          <circle cx="47" cy="59" r="2" fill="#FFFFFF" />
          <circle cx="75" cy="61" r="5.5" fill="#18181B" />
          <circle cx="77" cy="59" r="2" fill="#FFFFFF" />
        </>
      )}

      {/* Rosy cheeks */}
      <ellipse cx="36" cy="68" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.65" />
      <ellipse cx="84" cy="68" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.65" />

      {/* Mouth */}
      {mood === 'cheer' ? (
        <path
          d="M52 66 Q60 76 68 66 Z"
          fill="#E11D48"
          stroke="#18181B"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ) : mood === 'think' ? (
        <path
          d="M55 68 Q60 66 65 69"
          fill="none"
          stroke="#18181B"
          strokeWidth="3"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M52 66 Q60 73 68 66"
          fill="none"
          stroke="#18181B"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}

      {/* Little waving arm for wave/cheer mood */}
      {(mood === 'wave' || mood === 'cheer') && (
        <g>
          <path
            d="M92 66 Q106 58 103 45"
            fill="none"
            stroke="#18181B"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="103" cy="44" r="5" fill="#FFD21E" stroke="#18181B" strokeWidth="2.5" />
        </g>
      )}

      {/* Tiny sparkle burst for cheer mood */}
      {mood === 'cheer' && (
        <>
          <path d="M14 26 L16 20 L18 26 L24 28 L18 30 L16 36 L14 30 L8 28 Z" fill="#F59E0B" />
          <path d="M104 20 L105.5 15 L107 20 L112 21.5 L107 23 L105.5 28 L104 23 L99 21.5 Z" fill="#F59E0B" />
        </>
      )}
    </svg>
  );
};
