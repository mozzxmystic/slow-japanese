import React from 'react';
import type { CourseItem, JlptLevel } from '../types/lms';

export const LEVEL_EMBLEM: Record<JlptLevel, { kana: string; bg: string; accent: string }> = {
  N5: { kana: 'あ', bg: 'bg-amber-100', accent: 'text-amber-900' },
  N4: { kana: '漢', bg: 'bg-sky-100', accent: 'text-sky-900' },
  N3: { kana: '語', bg: 'bg-emerald-100', accent: 'text-emerald-900' },
  N2: { kana: '文', bg: 'bg-purple-100', accent: 'text-purple-900' },
  N1: { kana: '極', bg: 'bg-rose-100', accent: 'text-rose-900' },
};

interface CourseThumbnailProps {
  course: Pick<CourseItem, 'title' | 'level' | 'thumbnailUrl' | 'thumbnailSymbol' | 'thumbnailLabel'>;
  variant?: 'square-sm' | 'square-md' | 'card-top' | 'spotlight';
  className?: string;
  children?: React.ReactNode;
}

export const CourseThumbnail: React.FC<CourseThumbnailProps> = ({
  course,
  variant = 'square-md',
  className = '',
  children,
}) => {
  const emblem = LEVEL_EMBLEM[course.level] || LEVEL_EMBLEM.N5;
  const symbol = (course.thumbnailSymbol ?? '').trim() || emblem.kana;
  const subLabel = (course.thumbnailLabel ?? '').trim() || course.level;
  const hasImage = Boolean(course.thumbnailUrl?.trim());

  const sizeClass =
    variant === 'square-sm'
      ? 'w-12 h-12 rounded-xl shrink-0'
      : variant === 'square-md'
        ? 'w-20 h-20 rounded-2xl shrink-0'
        : variant === 'card-top'
          ? 'h-28 w-full rounded-2xl'
          : 'h-32 w-full rounded-2xl';

  const symbolTextClass =
    variant === 'square-sm'
      ? symbol.length > 2
        ? 'text-xs'
        : 'text-lg'
      : variant === 'square-md'
        ? symbol.length > 3
          ? 'text-base'
          : symbol.length > 1
            ? 'text-xl'
            : 'text-2xl'
        : symbol.length > 4
          ? 'text-xl'
          : symbol.length > 2
            ? 'text-2xl'
            : 'text-4xl';

  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center select-none ${
        hasImage ? 'bg-zinc-100' : `${emblem.bg} ${emblem.accent}`
      } ${sizeClass} ${className}`}
    >
      {hasImage ? (
        <img
          src={course.thumbnailUrl}
          alt={course.title}
          className="w-full h-full object-cover"
        />
      ) : (
        <>
          <span
            className={`jp-font font-extrabold leading-tight max-w-full px-1.5 truncate text-center ${symbolTextClass}`}
          >
            {symbol}
          </span>
          {variant !== 'square-sm' && (
            <span className="text-[10px] font-bold mt-0.5 max-w-full px-1.5 truncate">
              {variant === 'card-top' && !(course.thumbnailLabel ?? '').trim()
                ? `JLPT ${subLabel}`
                : subLabel}
            </span>
          )}
        </>
      )}
      {children}
    </div>
  );
};
