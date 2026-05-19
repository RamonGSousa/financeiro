import { useMemo, useRef } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtCompact, fmtCurrency } from "@/lib/format";
import { CHART_COLORS, EXPENSE_DONUT_FILLS } from "@/lib/chartTheme";

/** Linha de dados para gráficos com eixo `label` e séries numéricas. */
export type ChartSeriesRow = Record<string, string | number>;

export type ChartSeriesKey = { key: string; color?: string; label?: string };

/** Igualdade superficial linha a linha (evita loop React #185 com Recharts + novas referências de `data`). */
function chartSeriesShallowEqual(a: ChartSeriesRow[], b: ChartSeriesRow[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ra = a[i]!;
    const rb = b[i]!;
    const keysA = Object.keys(ra);
    const keysB = Object.keys(rb);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (ra[k] !== rb[k]) return false;
    }
  }
  return true;
}

function chartKeysEqual(a: ChartSeriesKey[], b: ChartSeriesKey[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.key !== b[i]!.key || a[i]!.color !== b[i]!.color || a[i]!.label !== b[i]!.label)
      return false;
  }
  return true;
}

function useStableSeriesData(data: ChartSeriesRow[]) {
  const ref = useRef(data);
  return useMemo(() => {
    if (chartSeriesShallowEqual(ref.current, data)) {
      return ref.current;
    }
    ref.current = data;
    return data;
  }, [data]);
}

function useStableSeriesKeys(keys: ChartSeriesKey[]) {
  const ref = useRef(keys);
  return useMemo(() => {
    if (chartKeysEqual(ref.current, keys)) {
      return ref.current;
    }
    ref.current = keys;
    return keys;
  }, [keys]);
}

function donutSlicesEqual(
  a: { name: string; value: number }[],
  b: { name: string; value: number }[],
) {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.name !== b[i]!.name || a[i]!.value !== b[i]!.value) return false;
  }
  return true;
}

function useStableDonutData(data: { name: string; value: number }[]) {
  const ref = useRef(data);
  return useMemo(() => {
    if (donutSlicesEqual(ref.current, data)) {
      return ref.current;
    }
    ref.current = data;
    return data;
  }, [data]);
}

const axisProps = {
  stroke: "oklch(1 0 0 / 0.3)",
  tick: { fill: "oklch(1 0 0 / 0.55)", fontSize: 11 },
  tickLine: false,
  axisLine: false,
};

const gridProps = { stroke: "oklch(1 0 0 / 0.06)", vertical: false };

const tooltipStyle = {
  contentStyle: {
    background: "oklch(0.20 0.014 250)",
    border: "1px solid oklch(1 0 0 / 0.10)",
    borderRadius: 12,
    fontSize: 12,
    boxShadow: "0 12px 40px -12px rgba(0,0,0,.6)",
  },
  itemStyle: { color: "oklch(0.97 0.005 250)" },
  labelStyle: { color: "oklch(0.7 0.015 250)", marginBottom: 4 },
  cursor: { fill: "oklch(1 0 0 / 0.04)" },
};

export function LineSeriesChart({
  data,
  keys,
  height = 260,
}: {
  data: ChartSeriesRow[];
  keys: ChartSeriesKey[];
  height?: number;
}) {
  const stableData = useStableSeriesData(data);
  const stableKeys = useStableSeriesKeys(keys);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={stableData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis tickFormatter={(v) => fmtCompact(v)} {...axisProps} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => fmtCurrency(v)} />
        {stableKeys.map((k, i) => (
          <Line
            key={k.key}
            type="monotone"
            dataKey={k.key}
            stroke={k.color || CHART_COLORS[i]}
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            name={k.label || k.key}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function BarSeriesChart({
  data,
  keys,
  height = 260,
  stacked = false,
}: {
  data: ChartSeriesRow[];
  keys: ChartSeriesKey[];
  height?: number;
  stacked?: boolean;
}) {
  const stableData = useStableSeriesData(data);
  const stableKeys = useStableSeriesKeys(keys);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={stableData}
        margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        barCategoryGap={"22%"}
      >
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis tickFormatter={(v) => fmtCompact(v)} {...axisProps} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => fmtCurrency(v)} />
        {stableKeys.map((k, i) => (
          <Bar
            key={k.key}
            dataKey={k.key}
            radius={[6, 6, 0, 0]}
            stackId={stacked ? "s" : undefined}
            fill={k.color || CHART_COLORS[i]}
            name={k.label || k.key}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AreaSeriesChart({
  data,
  keys,
  height = 260,
}: {
  data: ChartSeriesRow[];
  keys: ChartSeriesKey[];
  height?: number;
}) {
  const stableData = useStableSeriesData(data);
  const stableKeys = useStableSeriesKeys(keys);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={stableData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          {stableKeys.map((k, i) => (
            <linearGradient key={k.key} id={`grad-${k.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={k.color || CHART_COLORS[i]} stopOpacity={0.45} />
              <stop offset="100%" stopColor={k.color || CHART_COLORS[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis tickFormatter={(v) => fmtCompact(v)} {...axisProps} />
        <Tooltip {...tooltipStyle} formatter={(v: number) => fmtCurrency(v)} />
        {stableKeys.map((k, i) => (
          <Area
            key={k.key}
            type="monotone"
            dataKey={k.key}
            strokeWidth={2}
            stroke={k.color || CHART_COLORS[i]}
            fill={`url(#grad-${k.key})`}
            name={k.label || k.key}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({
  data,
  height = 260,
  innerRadius = 60,
  outerRadius = 100,
  expensePalette,
}: {
  data: { name: string; value: number }[];
  height?: number;
  innerRadius?: number;
  outerRadius?: number;
  /** Fatias em tons de vermelho (despesas por categoria) */
  expensePalette?: boolean;
}) {
  const stableData = useStableDonutData(data);
  const fills = expensePalette ? EXPENSE_DONUT_FILLS : CHART_COLORS;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={stableData}
          dataKey="value"
          nameKey="name"
          innerRadius={innerRadius}
          outerRadius={outerRadius}
          paddingAngle={2}
          stroke="none"
        >
          {stableData.map((_, i) => (
            <Cell key={i} fill={fills[i % fills.length]} />
          ))}
        </Pie>
        <Tooltip {...tooltipStyle} formatter={(v: number) => fmtCurrency(v)} />
        <Legend wrapperStyle={{ fontSize: 11, color: "oklch(0.75 0.01 250)" }} iconType="circle" />
      </PieChart>
    </ResponsiveContainer>
  );
}
