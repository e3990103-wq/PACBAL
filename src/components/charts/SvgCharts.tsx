import React, { useState } from 'react';

export interface StackedBarDatum {
  label: string;
  sublabel?: string;
  nPct: number;
  prPct: number;
  rPct: number;
  nCount: number;
  prCount: number;
  rCount: number;
  total: number;
}

interface StackedDistributionChartProps {
  chartId: string;
  title: string;
  subtitle?: string;
  data: StackedBarDatum[];
  height?: number;
}

export const StackedDistributionChart: React.FC<StackedDistributionChartProps> = ({
  chartId,
  title,
  subtitle,
  data,
  height = 290,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 720;
  const padTop = 36;
  const padRight = 24;
  const padBottom = 56;
  const padLeft = 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const barCount = Math.max(1, data.length);
  const slotW = plotW / barCount;
  const barW = Math.min(54, Math.max(22, slotW * 0.56));

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#16A34A] inline-block" />
            Normatiu (N)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#D97706] inline-block" />
            Addicional (PR)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#DC2626] inline-block" />
            Substancial (R)
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
          Sense dades avaluades per a aquesta selecció.
        </div>
      ) : (
        <div className="relative">
          <svg
            id={chartId}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block font-sans"
            role="img"
            aria-label={title}
          >
            <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = padTop + plotH - (tick / 100) * plotH;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#64748B"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {data.map((d, i) => {
              const cx = padLeft + i * slotW + slotW / 2;
              const x = cx - barW / 2;
              const hasData = d.total > 0;

              const nH = hasData ? (d.nPct / 100) * plotH : 0;
              const prH = hasData ? (d.prPct / 100) * plotH : 0;
              const rH = hasData ? (d.rPct / 100) * plotH : 0;

              const yN = padTop + plotH - nH;
              const yPR = yN - prH;
              const yR = yPR - rH;

              return (
                <g
                  key={d.label + i}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  {!hasData ? (
                    <rect
                      x={x}
                      y={padTop}
                      width={barW}
                      height={plotH}
                      fill="#F1F5F9"
                      stroke="#E2E8F0"
                      strokeWidth="1"
                      rx="3"
                    />
                  ) : (
                    <>
                      {nH > 0 && (
                        <rect x={x} y={yN} width={barW} height={nH} fill="#16A34A" opacity={hoveredIdx === i ? 0.92 : 1} />
                      )}
                      {prH > 0 && (
                        <rect x={x} y={yPR} width={barW} height={prH} fill="#D97706" opacity={hoveredIdx === i ? 0.92 : 1} />
                      )}
                      {rH > 0 && (
                        <rect x={x} y={yR} width={barW} height={rH} fill="#DC2626" opacity={hoveredIdx === i ? 0.92 : 1} />
                      )}

                      {nH >= 16 && (
                        <text
                          x={cx}
                          y={yN + nH / 2 + 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#FFFFFF"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {Math.round(d.nPct)}%
                        </text>
                      )}
                      {prH >= 16 && (
                        <text
                          x={cx}
                          y={yPR + prH / 2 + 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#FFFFFF"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {Math.round(d.prPct)}%
                        </text>
                      )}
                      {rH >= 16 && (
                        <text
                          x={cx}
                          y={yR + rH / 2 + 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#FFFFFF"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {Math.round(d.rPct)}%
                        </text>
                      )}
                    </>
                  )}

                  <text
                    x={cx}
                    y={padTop + plotH + 18}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill="#0F172A"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {d.label}
                  </text>
                  {d.sublabel && (
                    <text
                      x={cx}
                      y={padTop + plotH + 34}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748B"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {d.sublabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {hoveredIdx !== null && data[hoveredIdx] && (
            <div className="mt-2 px-3 py-2 bg-slate-900 text-white rounded-lg text-xs flex flex-wrap items-center justify-between gap-4 tabular-nums">
              <span className="font-semibold">{data[hoveredIdx].label}</span>
              <span>
                N: {data[hoveredIdx].nCount} ({data[hoveredIdx].nPct.toFixed(1)}%) · PR: {data[hoveredIdx].prCount} (
                {data[hoveredIdx].prPct.toFixed(1)}%) · R: {data[hoveredIdx].rCount} ({data[hoveredIdx].rPct.toFixed(1)}%) ·
                Total: {data[hoveredIdx].total}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface GroupedSeries {
  key: string;
  label: string;
  color: string;
}

export interface GroupedBarItem {
  category: string;
  sublabel?: string;
  values: Record<string, number | null>;
  normTarget?: number;
}

interface GroupedComparisonBarChartProps {
  chartId: string;
  title: string;
  subtitle?: string;
  items: GroupedBarItem[];
  series: GroupedSeries[];
  maxY: number;
  unitLabel?: string;
  height?: number;
}

export const GroupedComparisonBarChart: React.FC<GroupedComparisonBarChartProps> = ({
  chartId,
  title,
  subtitle,
  items,
  series,
  maxY,
  unitLabel = '',
  height = 300,
}) => {
  const [hoveredInfo, setHoveredInfo] = useState<string | null>(null);

  const width = 760;
  const padTop = 36;
  const padRight = 24;
  const padBottom = 56;
  const padLeft = 52;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const catCount = Math.max(1, items.length);
  const slotW = plotW / catCount;
  const groupW = Math.min(slotW * 0.74, series.length * 40 + (series.length - 1) * 6);
  const singleBarW = Math.max(12, Math.min(34, (groupW - (series.length - 1) * 4) / Math.max(1, series.length)));

  const safeMax = Math.max(1, maxY);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(safeMax * f * 10) / 10);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs inline-block" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
          {items.some((it) => it.normTarget !== undefined) && (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <span className="w-4 border-t-2 border-dashed border-emerald-600 inline-block" />
              Llindar Normatiu
            </span>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
          No hi ha dades disponibles per comparar.
        </div>
      ) : (
        <div>
          <svg
            id={chartId}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block font-sans"
            role="img"
            aria-label={title}
          >
            <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
            {ticks.map((tick, idx) => {
              const y = padTop + plotH - (tick / safeMax) * plotH;
              return (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#64748B"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {tick}
                    {unitLabel}
                  </text>
                </g>
              );
            })}

            {items.map((item, cIdx) => {
              const slotCenter = padLeft + cIdx * slotW + slotW / 2;
              const actualGroupW = series.length * singleBarW + (series.length - 1) * 4;
              const groupStart = slotCenter - actualGroupW / 2;

              return (
                <g key={item.category + cIdx}>
                  {series.map((s, sIdx) => {
                    const val = item.values[s.key];
                    const bx = groupStart + sIdx * (singleBarW + 4);
                    if (val === null || val === undefined || Number.isNaN(val)) {
                      return (
                        <rect
                          key={s.key}
                          x={bx}
                          y={padTop + plotH - 4}
                          width={singleBarW}
                          height={4}
                          fill="#E2E8F0"
                        />
                      );
                    }
                    const clamped = Math.min(safeMax, Math.max(0, val));
                    const bh = (clamped / safeMax) * plotH;
                    const by = padTop + plotH - bh;
                    return (
                      <g
                        key={s.key}
                        onMouseEnter={() =>
                          setHoveredInfo(`${item.category} · ${s.label}: ${val.toFixed(1)}${unitLabel}`)
                        }
                        onMouseLeave={() => setHoveredInfo(null)}
                        className="cursor-pointer"
                      >
                        <rect x={bx} y={by} width={singleBarW} height={bh} fill={s.color} rx="2" />
                        <text
                          x={bx + singleBarW / 2}
                          y={Math.max(padTop - 4, by - 5)}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="600"
                          fill="#334155"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {val.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  {item.normTarget !== undefined && (
                    <line
                      x1={groupStart - 4}
                      x2={groupStart + actualGroupW + 4}
                      y1={padTop + plotH - (Math.min(safeMax, item.normTarget) / safeMax) * plotH}
                      y2={padTop + plotH - (Math.min(safeMax, item.normTarget) / safeMax) * plotH}
                      stroke="#059669"
                      strokeWidth="1.75"
                      strokeDasharray="4 3"
                    />
                  )}

                  <text
                    x={slotCenter}
                    y={padTop + plotH + 18}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill="#0F172A"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {item.category}
                  </text>
                  {item.sublabel && (
                    <text
                      x={slotCenter}
                      y={padTop + plotH + 34}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748B"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {item.sublabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {hoveredInfo && (
            <div className="mt-2 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-medium tabular-nums inline-block">
              {hoveredInfo}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface TrendLineSeries {
  key: string;
  label: string;
  color: string;
}

export interface TrendPoint {
  xLabel: string;
  values: Record<string, number | null>;
}

interface MultiLineTrendChartProps {
  chartId: string;
  title: string;
  subtitle?: string;
  points: TrendPoint[];
  series: TrendLineSeries[];
  maxY: number;
  unitLabel?: string;
  height?: number;
}

export const MultiLineTrendChart: React.FC<MultiLineTrendChartProps> = ({
  chartId,
  title,
  subtitle,
  points,
  series,
  maxY,
  unitLabel = '',
  height = 290,
}) => {
  const width = 760;
  const padTop = 30;
  const padRight = 32;
  const padBottom = 46;
  const padLeft = 52;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const safeMax = Math.max(1, maxY);

  const getX = (idx: number) => {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    const clamped = Math.min(safeMax, Math.max(0, val));
    return padTop + plotH - (clamped / safeMax) * plotH;
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(safeMax * f * 10) / 10);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: s.color }} />
              <span className="w-2 h-2 rounded-full inline-block -ml-2" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
          Sense punts suficients per dibuixar la tendència.
        </div>
      ) : (
        <svg
          id={chartId}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block font-sans"
          role="img"
          aria-label={title}
        >
          <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
          {ticks.map((t, i) => {
            const y = getY(t);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#64748B"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {t}
                  {unitLabel}
                </text>
              </g>
            );
          })}

          {series.map((s) => {
            const validCoords: { x: number; y: number; val: number }[] = [];
            points.forEach((p, idx) => {
              const v = p.values[s.key];
              if (v !== null && v !== undefined && !Number.isNaN(v)) {
                validCoords.push({ x: getX(idx), y: getY(v), val: v });
              }
            });

            const pathD = validCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

            return (
              <g key={s.key}>
                {validCoords.length >= 2 && (
                  <path d={pathD} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                )}
                {validCoords.map((c, idx) => (
                  <g key={idx}>
                    <circle cx={c.x} cy={c.y} r="4.5" fill="#FFFFFF" stroke={s.color} strokeWidth="2.5" />
                    <text
                      x={c.x}
                      y={c.y - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill={s.color}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {c.val.toFixed(1)}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}

          {points.map((p, idx) => (
            <text
              key={p.xLabel + idx}
              x={getX(idx)}
              y={padTop + plotH + 22}
              textAnchor="middle"
              fontSize="12"
              fontWeight="600"
              fill="#0F172A"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              {p.xLabel}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
};

export interface IndicatorColumnsChartProps {
  chartId: string;
  shortLabel: string;
  fullLabel: string;
  subtitle?: string;
  mean: number | null;
  stdDev: number | null;
  nPct: number;
  prPct: number;
  rPct: number;
  nCount: number;
  prCount: number;
  rCount: number;
  total: number;
}

export const IndicatorColumnsChart: React.FC<IndicatorColumnsChartProps> = ({
  chartId,
  shortLabel,
  fullLabel,
  subtitle,
  mean,
  stdDev,
  nPct,
  prPct,
  rPct,
  nCount,
  prCount,
  rCount,
  total,
}) => {
  const width = 420;
  const height = 240;
  const padTop = 32;
  const padRight = 20;
  const padBottom = 46;
  const padLeft = 44;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const columns = [
    { key: 'N', label: 'Normatiu', pct: nPct, count: nCount, color: '#16A34A' },
    { key: 'PR', label: 'Addicional', pct: prPct, count: prCount, color: '#D97706' },
    { key: 'R', label: 'Substancial', pct: rPct, count: rCount, color: '#DC2626' },
  ];

  const slotW = plotW / 3;
  const barW = 54;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {shortLabel} · {fullLabel}
          </h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600">
          Promig: <strong className="text-slate-900">{mean !== null ? mean.toFixed(1) : '—'}</strong> · DE:{' '}
          <strong className="text-slate-900">{stdDev !== null ? stdDev.toFixed(1) : '—'}</strong>
        </div>
      </div>

      {total === 0 ? (
        <div className="h-48 flex items-center justify-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
          Sense dades avaluades per a aquest indicador.
        </div>
      ) : (
        <svg
          id={chartId}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block font-sans"
          role="img"
          aria-label={`${shortLabel} ${fullLabel}`}
        >
          <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = padTop + plotH - (tick / 100) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="#64748B"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {columns.map((col, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2;
            const x = cx - barW / 2;
            const clamped = Math.min(100, Math.max(0, col.pct));
            const bh = (clamped / 100) * plotH;
            const by = padTop + plotH - bh;

            return (
              <g key={col.key}>
                {bh > 0 && <rect x={x} y={by} width={barW} height={bh} fill={col.color} rx="3" />}
                <text
                  x={cx}
                  y={Math.max(14, by - 7)}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill="#0F172A"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {col.pct.toFixed(1)}%
                </text>
                {bh >= 20 && (
                  <text
                    x={cx}
                    y={by + bh / 2 + 4}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#FFFFFF"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {col.count} al.
                  </text>
                )}
                <text
                  x={cx}
                  y={padTop + plotH + 18}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="600"
                  fill="#0F172A"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {col.label} ({col.key})
                </text>
                {bh < 20 && (
                  <text
                    x={cx}
                    y={padTop + plotH + 33}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748B"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {col.count} al.
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};

