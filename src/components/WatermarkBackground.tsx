import React from 'react';

export function WatermarkBackground() {
  const rows = Array.from({ length: 10 });
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div
        className="absolute -inset-[40%] flex flex-col justify-between gap-14"
        style={{ transform: 'rotate(-15deg)' }}
      >
        {rows.map((_, rIdx) => (
          <div
            key={rIdx}
            className="flex whitespace-nowrap gap-16 text-[11px] font-semibold tracking-[0.22em]"
            style={{
              color: 'var(--watermark-color)',
              marginLeft: rIdx % 2 === 0 ? '0px' : '-90px',
            }}
          >
            {Array.from({ length: 8 }).map((__, cIdx) => (
              <span key={cIdx}>EVENT HIVE TEAM • Event Hive</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
