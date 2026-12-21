import React from 'react';

interface NewStarburstBadgeProps {
  label?: string;
  bgColor?: string;
  sizeClass?: string;
}

function getLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 0.25;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const NewStarburstBadge: React.FC<NewStarburstBadgeProps> = ({
  label = 'NEW',
  bgColor = '#EF4444',
  sizeClass = 'w-11 h-11',
}) => {
  const display = (label || 'NEW').trim().toUpperCase().slice(0, 6);
  const lum = getLuminance(bgColor);
  const isBrightBg = lum > 0.6;
  const strokeColor = isBrightBg ? '#141410' : bgColor.toLowerCase() === '#141410' ? '#FFD21E' : '#18181B';
  const ringColor = isBrightBg ? '#141410' : '#FFD21E';
  const textColor = isBrightBg ? '#141410' : '#FEF08A';
  const fontSize = display.length >= 5 ? 10 : display.length === 4 ? 12 : 14.5;

  return (
    <svg
      viewBox="0 0 64 64"
      aria-label={`${display} badge`}
      className={`${sizeClass} drop-shadow-sm select-none -rotate-6`}
    >
      <polygon
        points="32,2 37.8,11.2 47.6,6.1 48.2,17 59.1,16.8 54.4,26.8 63.4,32 54.4,37.2 59.1,47.2 48.2,47 47.6,57.9 37.8,52.8 32,62 26.2,52.8 16.4,57.9 15.8,47 4.9,47.2 9.6,37.2 0.6,32 9.6,26.8 4.9,16.8 15.8,17 16.4,6.1 26.2,11.2"
        fill={bgColor}
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="none"
        stroke={ringColor}
        strokeWidth="1.4"
        strokeDasharray="2.4 2.4"
      />
      <text
        x="32"
        y="33.5"
        textAnchor="middle"
        dominantBaseline="central"
        transform="rotate(-12 32 32)"
        fontSize={fontSize}
        fontWeight="900"
        letterSpacing="0.4"
        fill={textColor}
      >
        {display}
      </text>
    </svg>
  );
};
