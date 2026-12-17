export interface PairedBarDatum {
  key: string;
  label: string;
  tooltipLabel?: string;
  primary: number;
  secondary: number;
}

interface PairedBarChartProps {
  title?: string;
  ariaLabel: string;
  data: PairedBarDatum[];
  primaryLabel: string;
  secondaryLabel: string;
  primaryClass: string;
  secondaryClass: string;
  emptyText?: string;
  footerNote?: string;
  className?: string;
}

export function PairedBarChart({
  title,
  ariaLabel,
  data,
  primaryLabel,
  secondaryLabel,
  primaryClass,
  secondaryClass,
  emptyText = 'No activity recorded in this period yet.',
  footerNote,
  className = '',
}: PairedBarChartProps) {
  const maxVal = data.reduce((m, d) => Math.max(m, d.primary, d.secondary), 0);
  const scaleMax = Math.max(1, maxVal);
  const width = 640;
  const height = 148;
  const padTop = 8;
  const chartH = height - padTop - 2;
  const count = Math.max(1, data.length);
  const slot = width / count;
  const gap = count > 120 ? 0.5 : count > 40 ? 1 : 2;
  const barW = Math.min(24, Math.max(1.2, (slot - gap) * 0.38));

  // Pick up to 4 crisp x-axis HTML ticks so labels never scale/blur inside SVG.
  const tickIndices: number[] = [];
  if (data.length === 1) {
    tickIndices.push(0);
  } else if (data.length === 2 || data.length === 3) {
    for (let i = 0; i < data.length; i += 1) tickIndices.push(i);
  } else if (data.length > 3) {
    tickIndices.push(
      0,
      Math.floor((data.length - 1) / 3),
      Math.floor(((data.length - 1) * 2) / 3),
      data.length - 1,
    );
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {title ? <h3 className="m-0 font-display text-sm font-bold text-ink">{title}</h3> : <span />}
        <div className="flex items-center gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <rect width="10" height="10" rx="2" className={primaryClass} />
            </svg>
            {primaryLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <rect width="10" height="10" rx="2" className={secondaryClass} />
            </svg>
            {secondaryLabel}
          </span>
        </div>
      </div>

      <div className="mt-3">
        <div className="flex items-stretch gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-36 w-7 shrink-0 flex-col justify-between py-0.5 text-right text-[11px] leading-none tabular-nums text-muted"
          >
            <span>{maxVal > 0 ? maxVal : ''}</span>
            <span>{maxVal >= 2 ? Math.round(maxVal / 2) : ''}</span>
            <span>0</span>
          </div>
          <div className="min-w-0 flex-1">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={ariaLabel}
              className="block h-36 w-full"
            >
              <line
                x1="0"
                y1={padTop}
                x2={width}
                y2={padTop}
                className="stroke-line"
                strokeWidth="1"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1="0"
                y1={padTop + chartH / 2}
                x2={width}
                y2={padTop + chartH / 2}
                className="stroke-line"
                strokeWidth="1"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1="0"
                y1={padTop + chartH}
                x2={width}
                y2={padTop + chartH}
                className="stroke-line-strong"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
              {data.map((d, i) => {
                const pH = d.primary > 0 ? Math.max(2, (d.primary / scaleMax) * chartH) : 0;
                const sH = d.secondary > 0 ? Math.max(2, (d.secondary / scaleMax) * chartH) : 0;
                const groupW = barW * 2 + gap;
                const x = i * slot + (slot - groupW) / 2;
                const tip = d.tooltipLabel ?? d.label;
                return (
                  <g key={d.key}>
                    <rect
                      x={i * slot}
                      y={0}
                      width={slot}
                      height={height}
                      className="fill-transparent"
                    >
                      <title>{`${tip} — ${d.primary} ${primaryLabel.toLowerCase()}, ${d.secondary} ${secondaryLabel.toLowerCase()}`}</title>
                    </rect>
                    {pH > 0 && (
                      <rect
                        x={x}
                        y={padTop + chartH - pH}
                        width={barW}
                        height={pH}
                        className={primaryClass}
                      >
                        <title>{`${tip}: ${d.primary} ${primaryLabel.toLowerCase()}`}</title>
                      </rect>
                    )}
                    {sH > 0 && (
                      <rect
                        x={x + barW + gap}
                        y={padTop + chartH - sH}
                        width={barW}
                        height={sH}
                        className={secondaryClass}
                      >
                        <title>{`${tip}: ${d.secondary} ${secondaryLabel.toLowerCase()}`}</title>
                      </rect>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 pl-[38px] text-xs tabular-nums text-muted">
          {tickIndices.map((idx) => (
            <span key={`${idx}-${data[idx]?.key ?? ''}`} className="truncate">
              {data[idx]?.label ?? ''}
            </span>
          ))}
        </div>
      </div>

      {(maxVal === 0 || footerNote) && (
        <p className="mt-2 m-0 text-xs text-muted">
          {maxVal === 0 ? emptyText : footerNote}
        </p>
      )}
    </div>
  );
}

export interface BreakdownRow {
  label: string;
  sublabel?: string;
  count: number;
}

interface HorizontalBreakdownProps {
  title?: string;
  subtitle?: string;
  rows: BreakdownRow[];
  barClass: string;
  emptyText?: string;
  denominator?: number;
  className?: string;
}

export function HorizontalBreakdown({
  title,
  subtitle,
  rows,
  barClass,
  emptyText,
  denominator,
  className = '',
}: HorizontalBreakdownProps) {
  const sum = rows.reduce((acc, r) => acc + r.count, 0);
  const base = denominator !== undefined ? denominator : sum;

  return (
    <div className={className}>
      {title && <h2 className="m-0 font-display text-base font-bold text-ink">{title}</h2>}
      {subtitle && <p className="mt-0.5 m-0 text-xs text-muted">{subtitle}</p>}
      {sum === 0 && emptyText ? (
        <p className="mt-4 m-0 text-sm text-muted">{emptyText}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((row) => {
            const rawPct = base > 0 ? (row.count / base) * 100 : 0;
            const displayPct = Math.round(rawPct);
            const barWidth = row.count > 0 ? Math.max(1.5, Math.min(100, rawPct)) : 0;
            return (
              <div key={row.label}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-ink">
                    {row.label}
                    {row.sublabel ? (
                      <span className="ml-1.5 text-xs font-normal text-muted">{row.sublabel}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {row.count} ({displayPct}%)
                  </span>
                </div>
                <svg
                  viewBox="0 0 100 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="block h-2 w-full overflow-hidden rounded bg-canvas-subtle"
                >
                  {barWidth > 0 && <rect width={barWidth} height="8" className={barClass} />}
                </svg>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
