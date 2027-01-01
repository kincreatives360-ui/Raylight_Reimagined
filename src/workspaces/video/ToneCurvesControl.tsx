import { useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import type { CurveChannelPoints, HueCurveMode } from '@/stores/video-grade-store';

export interface ToneCurvesControlProps {
  curves: {
    master: CurveChannelPoints;
    r: CurveChannelPoints;
    g: CurveChannelPoints;
    b: CurveChannelPoints;
  };
  hueCurveMode: HueCurveMode;
  hueCurvePoints: number[];
  onChange: (channel: 'master' | 'r' | 'g' | 'b', next: CurveChannelPoints) => void;
  onChangeHueCurve: (mode: HueCurveMode, points: number[]) => void;
}

const CHANNEL_COLOR = {
  master: '#f8fafc',
  r: '#ef4444',
  g: '#22c55e',
  b: '#3b82f6',
} as const;

const HUE_CURVE_MODES: readonly HueCurveMode[] = [
  'Shift one color',
  'Saturate one color',
  'Brighten one color',
  'Saturation by brightness',
  'Saturation by saturation',
];

const HUE_POINT_COLORS = ['#ef4444', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#d946ef'] as const;

/**
 * Interactive Luma, R, G, B & Colors (Hue-vs-Hue/Sat/Luma) Tone Curves editor (Stage S13 F-096).
 */
export function ToneCurvesControl({
  curves,
  hueCurveMode,
  hueCurvePoints,
  onChange,
  onChangeHueCurve,
}: ToneCurvesControlProps) {
  const [channel, setChannel] = useState<'master' | 'r' | 'g' | 'b' | 'colors'>('master');
  const svgRef = useRef<SVGSVGElement>(null);
  const activePtRef = useRef<'shadows' | 'midtones' | 'highlights' | null>(null);
  const activeHueIdxRef = useRef<number | null>(null);

  const sy = (v: number) => 110 - Math.min(1, Math.max(0, v)) * 100;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();

    if (channel === 'colors') {
      const idx = activeHueIdxRef.current;
      if (idx === null) return;
      const svgY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 110;
      const normY = (98 - svgY) / 86;
      const nextPts = [...hueCurvePoints];
      nextPts[idx] = Math.round(Math.min(1, Math.max(0, normY)) * 100) / 100;
      onChangeHueCurve(hueCurveMode, nextPts);
      return;
    }

    const key = activePtRef.current;
    if (!key) return;
    const normY = 1 - Math.min(1, Math.max(0, (e.clientY - rect.top - 10) / Math.max(1, rect.height - 20)));
    const pts = curves[channel];
    onChange(channel, { ...pts, [key]: Math.round(normY * 100) / 100 });
  };

  return (
    <div data-ui="footage.grade.curves" className="space-y-2 pt-1">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          {(
            [
              ['master', 'Luma'],
              ['r', 'R'],
              ['g', 'G'],
              ['b', 'B'],
              ['colors', 'Colors'],
            ] as const
          ).map(([ch, label]) => (
            <Button
              key={ch}
              size="xs"
              variant={channel === ch ? 'primary' : 'secondary'}
              onClick={() => setChannel(ch)}
              className="h-5 px-1.5 text-[10px]"
            >
              {label}
            </Button>
          ))}
        </div>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            if (channel === 'colors') {
              onChangeHueCurve(hueCurveMode, [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
            } else {
              onChange(channel, { shadows: 0.25, midtones: 0.5, highlights: 0.75 });
            }
          }}
          className="h-5 px-1.5 text-[10px]"
        >
          Reset
        </Button>
      </div>

      {channel === 'colors' ? (
        <div className="space-y-1.5">
          <Select
            ariaLabel="Color curve mode"
            value={hueCurveMode}
            options={HUE_CURVE_MODES}
            onValueChange={(val) => onChangeHueCurve(val as HueCurveMode, hueCurvePoints)}
            className="h-6 text-[11px]"
          />
          <div className="relative">
            <svg
              ref={svgRef}
              viewBox="0 0 180 110"
              onPointerMove={onMove}
              onPointerUp={() => { activeHueIdxRef.current = null; }}
              onPointerCancel={() => { activeHueIdxRef.current = null; }}
              className="h-28 w-full rounded-md border border-border bg-background select-none"
            >
              <defs>
                <linearGradient id="hueStripGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.24" />
                  <stop offset="20%" stopColor="#eab308" stopOpacity="0.24" />
                  <stop offset="40%" stopColor="#22c55e" stopOpacity="0.24" />
                  <stop offset="60%" stopColor="#06b6d4" stopOpacity="0.24" />
                  <stop offset="80%" stopColor="#3b82f6" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#d946ef" stopOpacity="0.24" />
                </linearGradient>
              </defs>
              <rect x="8" y="8" width="164" height="94" fill="url(#hueStripGrad)" rx="3" />
              <line x1="8" y1="55" x2="172" y2="55" stroke="currentColor" className="text-border" strokeDasharray="2 2" />
              <polyline
                fill="none"
                stroke="#f8fafc"
                strokeWidth="1.75"
                points={hueCurvePoints
                  .map((v, i) => `${14 + i * 30},${98 - Math.min(1, Math.max(0, v)) * 86}`)
                  .join(' ')}
              />
              {hueCurvePoints.map((v, i) => {
                const cx = 14 + i * 30;
                const cy = 98 - Math.min(1, Math.max(0, v)) * 86;
                return (
                  <circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r="4"
                    fill={HUE_POINT_COLORS[i] ?? '#fff'}
                    stroke="#111"
                    strokeWidth="1.5"
                    className="cursor-ns-resize"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      svgRef.current?.setPointerCapture(e.pointerId);
                      activeHueIdxRef.current = i;
                    }}
                  />
                );
              })}
            </svg>
            <span className="pointer-events-none absolute top-1 left-2 text-[9px] text-muted-foreground">
              {hueCurveMode === 'Shift one color' ? '+180°' : hueCurveMode === 'Brighten one color' ? 'Light' : '2x'}
            </span>
            <span className="pointer-events-none absolute bottom-1 left-2 text-[9px] text-muted-foreground">
              {hueCurveMode === 'Shift one color' ? '-180°' : hueCurveMode === 'Brighten one color' ? 'Dark' : 'Grey'}
            </span>
          </div>
        </div>
      ) : (
        <svg
          ref={svgRef}
          viewBox="0 0 120 120"
          onPointerMove={onMove}
          onPointerUp={() => { activePtRef.current = null; }}
          onPointerCancel={() => { activePtRef.current = null; }}
          className="h-28 w-full rounded-md border border-border bg-background select-none"
        >
          <line x1="10" y1="110" x2="110" y2="10" stroke="currentColor" className="text-border" strokeDasharray="2 2" />
          <polyline
            points={`10,110 35,${sy(curves[channel].shadows)} 60,${sy(curves[channel].midtones)} 85,${sy(curves[channel].highlights)} 110,10`}
            stroke={CHANNEL_COLOR[channel]}
            fill="none"
            strokeWidth="2"
          />
          {(
            [
              ['shadows', 35, curves[channel].shadows],
              ['midtones', 60, curves[channel].midtones],
              ['highlights', 85, curves[channel].highlights],
            ] as const
          ).map(([key, cx, val]) => (
            <circle
              key={key}
              cx={cx}
              cy={sy(val)}
              r="4.5"
              fill={CHANNEL_COLOR[channel]}
              stroke="#111"
              strokeWidth="1.5"
              className="cursor-ns-resize"
              onPointerDown={(e) => {
                e.stopPropagation();
                svgRef.current?.setPointerCapture(e.pointerId);
                activePtRef.current = key;
              }}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
