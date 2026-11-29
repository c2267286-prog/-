import React from 'react';
import { PAPER_DIMENSIONS_MM } from '../constants/fonts';
import { PageLayoutSettings } from '../types/editor';

interface RulerBarProps {
  layout: PageLayoutSettings;
  zoom: number;
}

export const RulerBar: React.FC<RulerBarProps> = ({ layout, zoom }) => {
  const dim = PAPER_DIMENSIONS_MM[layout.paperSize];
  const widthMm = layout.orientation === 'portrait' ? dim.widthMm : dim.heightMm;
  const cmTotal = Math.floor(widthMm / 10);
  const scale = zoom / 100;

  return (
    <div className="no-print w-full flex justify-center bg-[#EAE8E1] border-b border-zinc-300/80 py-1 overflow-hidden select-none shrink-0">
      <div
        className="relative h-5 bg-[#FAF9F6] border border-zinc-300/80 flex items-end"
        style={{
          width: `${widthMm * scale}mm`,
          transition: 'width 150ms ease',
        }}
      >
        {/* Left margin shade */}
        <div
          className="absolute top-0 bottom-0 left-0 bg-zinc-200/75 border-r border-blue-500/40"
          style={{ width: `${(layout.margins.left / widthMm) * 100}%` }}
        />
        {/* Right margin shade */}
        <div
          className="absolute top-0 bottom-0 right-0 bg-zinc-200/75 border-l border-blue-500/40"
          style={{ width: `${(layout.margins.right / widthMm) * 100}%` }}
        />

        {/* Centimeter ticks */}
        {Array.from({ length: cmTotal + 1 }).map((_, cm) => {
          const leftPct = ((cm * 10) / widthMm) * 100;
          return (
            <div
              key={cm}
              className="absolute bottom-0 flex flex-col items-start pointer-events-none"
              style={{ left: `${leftPct}%` }}
            >
              {cm > 0 && cm < cmTotal && (
                <span
                  className="text-[9px] text-zinc-500 tabular-nums -translate-x-1/2 mb-0.5"
                  style={{ fontFamily: '"JetBrains Mono", monospace' }}
                >
                  {cm}
                </span>
              )}
              <div className="w-px h-2 bg-zinc-400" />
            </div>
          );
        })}

        {/* Half-centimeter ticks */}
        {Array.from({ length: cmTotal }).map((_, cm) => {
          const leftPct = (((cm * 10 + 5) / widthMm) * 100);
          return (
            <div
              key={`half-${cm}`}
              className="absolute bottom-0 w-px h-1 bg-zinc-300 pointer-events-none"
              style={{ left: `${leftPct}%` }}
            />
          );
        })}
      </div>
    </div>
  );
};
