import React from 'react';
import type { JlptLevel } from '../types/lms';

export type SelectableLevel = JlptLevel | 'ALL';

interface GameLevelModalProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  levels: SelectableLevel[];
  selectedLevel: SelectableLevel;
  onSelectLevel: (level: SelectableLevel) => void;
  onConfirm: () => void;
  onCancel?: () => void;
  confirmLabel?: string;
  loading?: boolean;
  error?: string;
  standalone?: boolean;
  children?: React.ReactNode;
}

export const GameLevelModal: React.FC<GameLevelModalProps> = ({
  title,
  subtitle,
  icon,
  levels,
  selectedLevel,
  onSelectLevel,
  onConfirm,
  onCancel,
  confirmLabel = 'Start Game',
  loading = false,
  error = '',
  standalone = false,
  children,
}) => {
  return (
    <div
      className={
        standalone
          ? 'flex-1 rounded-3xl bg-zinc-950/55 p-4 sm:p-6 min-h-[420px] flex items-center justify-center'
          : 'absolute inset-0 z-30 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto'
      }
    >
      <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-sm w-full border border-zinc-200 shadow-xl space-y-4 my-auto">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#FFD21E] text-zinc-950 mx-auto flex items-center justify-center">
            {icon}
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-zinc-950">{title}</h2>
            {subtitle && <p className="text-xs text-zinc-500 mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide text-center">
            Select JLPT Level
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {levels.map((lv) => {
              const active = selectedLevel === lv;
              return (
                <button
                  key={lv}
                  type="button"
                  onClick={() => onSelectLevel(lv)}
                  className={`w-[calc(33.333%-0.34rem)] py-2.5 px-2 rounded-xl border-2 text-xs font-extrabold transition-all active:scale-[0.97] ${
                    active
                      ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950 shadow-xs'
                      : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-950 text-zinc-800'
                  }`}
                >
                  {lv === 'ALL' ? 'All Levels' : `JLPT ${lv}`}
                </button>
              );
            })}
          </div>
        </div>

        {children}

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-semibold text-rose-700 text-center">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold text-xs transition-colors"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="flex-1 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 font-extrabold text-sm transition-colors disabled:opacity-50"
          >
            {loading ? 'Loading...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
