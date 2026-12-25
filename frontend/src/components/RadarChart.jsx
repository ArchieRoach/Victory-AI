import { useMemo } from "react";
import {
  Radar,
  RadarChart as RechartsRadarChart,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
} from "recharts";
import { usePalette } from "@/hooks/useColorScheme";
import { tx } from "@/i18n/tx";

const DIMENSIONS = [
  "Jab",
  "Cross",
  "Left Hook",
  "Right Hook",
  "Uppercut",
  "Guard Position",
  "Head Movement",
  "Footwork",
  "Slip",
  "Roll",
  "Parry",
  "Body Movement",
  "Combination Flow",
  "Ring Generalship",
  "Punch Balance",
  "Punch Accuracy",
];

export const RadarChart = ({
  currentScores,
  previousScores,
  overallScore,
  onDimensionClick,
}) => {
  const p = usePalette();
  const data = useMemo(() => {
    return DIMENSIONS.map((dim) => {
      const current = currentScores?.find((s) => s.dimension_name === dim);
      const previous = previousScores?.find((s) => s.dimension_name === dim);

      return {
        dimension: dim,
        // Shortened labels for mobile
        shortLabel:
          dim.length > 10 ? dim.split(" ")[0].substring(0, 8) : dim.substring(0, 8),
        current: current?.score || 0,
        previous: previous?.score || 0,
        fullMark: 10,
      };
    });
  }, [currentScores, previousScores]);

  const handleClick = (data) => {
    if (onDimensionClick && data?.dimension) {
      onDimensionClick(data.dimension);
    }
  };

  return (
    <div className="relative" data-testid="radar-chart">
      <ResponsiveContainer width="100%" height={300}>
        <RechartsRadarChart
          cx="50%"
          cy="50%"
          outerRadius="70%"
          data={data}
          onClick={(e) => e?.activePayload?.[0]?.payload && handleClick(e.activePayload[0].payload)}
        >
          <PolarGrid stroke={p.border} strokeWidth={1} />
          <PolarAngleAxis
            dataKey="shortLabel"
            tick={{ fill: p.muted, fontSize: 10 }}
            tickLine={false}
          />

          {/* Previous session (ghost) */}
          {previousScores && previousScores.length > 0 && (
            <Radar
              name="Previous"
              dataKey="previous"
              stroke={p.teal}
              strokeWidth={1}
              fill={p.teal}
              fillOpacity={0.1}
              dot={false}
            />
          )}

          {/* Current session */}
          <Radar
            name="Current"
            dataKey="current"
            stroke={p.lime}
            strokeWidth={2}
            fill={p.lime}
            fillOpacity={0.3}
            dot={{ fill: p.lime, r: 3 }}
          />
        </RechartsRadarChart>
      </ResponsiveContainer>

      {/* Center Score */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="text-center">
          <span className="radar-center-score text-4xl text-victory-accent">
            {overallScore?.toFixed(1) || "—"}
          </span>
          <span className="text-victory-muted text-sm block">/10</span>
        </div>
      </div>

      {/* Legend — the two series are told apart by more than color alone (dots vs
          no dots, solid vs faint fill), but that's not obvious without this. */}
      {previousScores && previousScores.length > 0 && (
        <div className="flex items-center justify-center gap-6 -mt-2 text-xs">
          <span className="flex items-center gap-2 text-victory-text">
            <span className="w-3 h-3 rounded-full border-2 border-victory-accent bg-victory-accent/30" />
            {tx("ui.radarChart.thisSession", "This session")}
          </span>
          <span className="flex items-center gap-2 text-victory-muted">
            <span className="w-3 h-3 rounded-full border border-dashed border-victory-teal" />
            {tx("ui.radarChart.lastSession", "Last session")}
          </span>
        </div>
      )}
    </div>
  );
};
