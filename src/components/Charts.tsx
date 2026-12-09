import React from 'react';

const PALETTE = ['#4f46e5', '#7c3aed', '#0d9488', '#d97706', '#2563eb', '#db2777', '#059669', '#6366f1'];

export function DonutChart({
  data,
  centerLabel,
  centerValue,
}: {
  data: { label: string; value: number }[];
  centerLabel: string;
  centerValue: string;
}) {
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0">
        <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth="22"
          />
          {total > 0 &&
            data.map((d, i) => {
              const pct = d.value / total;
              const dash = pct * circumference;
              const offset = -cumulative * circumference;
              cumulative += pct;
              return (
                <circle
                  key={d.label}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={PALETTE[i % PALETTE.length]}
                  strokeWidth="22"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{centerLabel}</span>
          <span className="text-base font-extrabold tabular-nums text-slate-900 dark:text-white">{centerValue}</span>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
        {data.map((d, i) => (
          <div key={d.label} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: PALETTE[i % PALETTE.length] }}
              />
              <span className="truncate text-slate-700 dark:text-slate-300">{d.label}</span>
            </div>
            <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0">
              ₹{d.value.toLocaleString('en-IN')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function IncomeExpenseBarChart({
  ticketRevenue,
  sponsorship,
  totalCost,
  netProfitLoss,
}: {
  ticketRevenue: number;
  sponsorship: number;
  totalCost: number;
  netProfitLoss: number;
}) {
  const bars = [
    { label: 'Tickets', value: ticketRevenue, color: '#4f46e5' },
    { label: 'Sponsors', value: sponsorship, color: '#0d9488' },
    { label: 'Total Cost', value: totalCost, color: '#d97706' },
    {
      label: netProfitLoss >= 0 ? 'Net Surplus' : 'Net Deficit',
      value: Math.abs(netProfitLoss),
      color: netProfitLoss >= 0 ? '#10b981' : '#e11d48',
    },
  ];
  const maxVal = Math.max(1000, ...bars.map((b) => b.value));

  return (
    <div className="space-y-3">
      {bars.map((b) => {
        const widthPct = Math.max(4, Math.round((b.value / maxVal) * 100));
        return (
          <div key={b.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">{b.label}</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                {b.label === 'Net Deficit' ? '-' : ''}₹{b.value.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${widthPct}%`, backgroundColor: b.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SimpleLineChart({
  points,
  valueKey,
  labelKey,
  stroke = '#4f46e5',
}: {
  points: Record<string, any>[];
  valueKey: string;
  labelKey: string;
  stroke?: string;
}) {
  if (points.length === 0) return null;
  const width = 460;
  const height = 160;
  const padX = 28;
  const padY = 20;
  const maxVal = Math.max(10, ...points.map((p) => Number(p[valueKey]) || 0));

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((Number(p[valueKey]) || 0) / maxVal) * (height - padY * 2);
    return { x, y, label: String(p[labelKey]), val: Number(p[valueKey]) || 0 };
  });

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height + 16}`} className="w-full h-44 overflow-visible">
      <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
      <path d={pathD} fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map((c, idx) => (
        <g key={idx}>
          <circle cx={c.x} cy={c.y} r="4.5" fill={stroke} />
          <text
            x={c.x}
            y={c.y - 10}
            textAnchor="middle"
            className="fill-slate-700 dark:fill-slate-300 text-[10px] font-semibold"
          >
            {c.val}
          </text>
          <text
            x={c.x}
            y={height}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[10px]"
          >
            {c.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function ClubComparisonBars({
  items,
  unit = '',
}: {
  items: { club: string; value: number; highlight?: boolean }[];
  unit?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-3">
      {items.map((item, idx) => (
        <div key={item.club} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className={`font-semibold ${item.highlight ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-200'}`}>
              {item.club} {item.highlight ? '(Your Club)' : ''}
            </span>
            <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
              {unit === '₹' ? `₹${item.value.toLocaleString('en-IN')}` : `${item.value}${unit}`}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.max(5, Math.round((item.value / max) * 100))}%`,
                backgroundColor: PALETTE[idx % PALETTE.length],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
