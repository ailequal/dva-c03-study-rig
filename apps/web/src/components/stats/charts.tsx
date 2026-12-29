/**
 * The four charts of the stats page. Plain data in, no server code.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };
const GRID = "var(--border)";
const TOOLTIP = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  cursor: { fill: "var(--muted)" },
};
export const STATE_COLORS = {
  new: "var(--chart-new)",
  learning: "var(--chart-learning)",
  learned: "var(--chart-learned)",
} as const;
const PASS_LINE = "var(--chart-pass)";

const asPercent = (value: number): string => `${value}%`;

/** The tooltip title of a bar, such as "1.2 Create and inspect commits". */
const groupLabel = (entry: unknown): string =>
  typeof entry === "object" &&
  entry !== null &&
  "id" in entry &&
  "title" in entry &&
  typeof entry.id === "string" &&
  typeof entry.title === "string"
    ? `${entry.id} ${entry.title}`
    : "";

export function DomainAccuracyChart({
  data,
  passScore,
}: Readonly<{
  data: ReadonlyArray<{ label: string; accuracy: number | null }>;
  passScore: number;
}>) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart
        data={data.map((entry) => ({
          label: entry.label,
          accuracy: entry.accuracy === null ? 0 : Math.round(entry.accuracy * 100),
        }))}
        margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
      >
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis
          domain={[0, 100]}
          tickFormatter={asPercent}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip {...TOOLTIP} formatter={(value) => [`${String(value)}%`, "Accuracy"]} />
        <ReferenceLine
          y={Math.round(passScore * 100)}
          stroke={PASS_LINE}
          strokeDasharray="4 4"
          label={{
            value: `pass ${Math.round(passScore * 100)}%`,
            position: "insideTopRight",
            fontSize: 11,
            fill: PASS_LINE,
          }}
        />
        <Bar dataKey="accuracy" fill="var(--chart-accuracy)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CoverageChart({
  data,
}: Readonly<{
  data: ReadonlyArray<{ label: string; new: number; learning: number; learned: number }>;
}>) {
  return (
    <ResponsiveContainer width="100%" height={60 + data.length * 36}>
      <BarChart
        data={[...data]}
        layout="vertical"
        margin={{ top: 0, right: 8, bottom: 0, left: 8 }}
      >
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={96}
        />
        <Tooltip {...TOOLTIP} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="learned" name="Learned" stackId="state" fill={STATE_COLORS.learned} />
        <Bar dataKey="learning" name="Learning" stackId="state" fill={STATE_COLORS.learning} />
        <Bar
          dataKey="new"
          name="New"
          stackId="state"
          fill={STATE_COLORS.new}
          radius={[0, 4, 4, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GroupAccuracyChart({
  data,
}: Readonly<{ data: ReadonlyArray<{ id: string; title: string; accuracy: number | null }> }>) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart
        data={data.map((entry) => ({
          id: entry.id,
          title: entry.title,
          accuracy: entry.accuracy === null ? null : Math.round(entry.accuracy * 100),
        }))}
        margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
      >
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="id" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis
          domain={[0, 100]}
          tickFormatter={asPercent}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          {...TOOLTIP}
          labelFormatter={(_label, payload) => groupLabel(payload[0]?.payload)}
          formatter={(value) => [value === null ? "No answers" : `${String(value)}%`, "Accuracy"]}
        />
        <Bar dataKey="accuracy" fill="var(--chart-accuracy)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ActivityChart({
  data,
}: Readonly<{ data: ReadonlyArray<{ day: string; answers: number }> }>) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart
        data={data.map((entry) => ({ ...entry, label: entry.day.slice(5) }))}
        margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
      >
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={4} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...TOOLTIP} formatter={(value) => [String(value), "Answers"]} />
        <Bar dataKey="answers" fill="var(--chart-accuracy)" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
