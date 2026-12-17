import React from 'react';

interface FuriganaTextProps {
  text: string;
  className?: string;
}

export const FuriganaText: React.FC<FuriganaTextProps> = ({ text, className = '' }) => {
  const lines = String(text || '').split('\n');

  return (
    <div className={`space-y-2.5 leading-relaxed ${className}`}>
      {lines.map((line, li) => {
        if (!line.trim()) {
          return <div key={li} className="h-1" />;
        }
        const parts = line.split(/(\{[^|}]+\|[^}]+\})/g);
        return (
          <p key={li} className="text-sm sm:text-[15px] text-zinc-800 jp-font">
            {parts.map((part, pi) => {
              const match = part.match(/^\{([^|]+)\|([^}]+)\}$/);
              if (match) {
                return (
                  <ruby key={pi} className="mx-0.5 font-semibold text-zinc-950">
                    {match[1]}
                    <rt className="text-[10px] font-medium text-amber-700 select-none">
                      {match[2]}
                    </rt>
                  </ruby>
                );
              }
              return <span key={pi}>{part}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
};
