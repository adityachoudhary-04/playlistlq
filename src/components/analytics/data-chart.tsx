"use client";

import { useId } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { duration } from "@/lib/duration";

type Point = { label: string; [key: string]: number | string | null };
type Series = { key: string; label: string };
const colors = ["var(--accent)", "var(--green)", "var(--chart-other)"];
const formatters = {
  duration: (value: number) => duration(value),
  count: (value: number) => value.toLocaleString(),
  views: (value: number) => value.toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 1 }),
};

export function DataChart({ title, data, series, unit = "duration", line = false, stacked = false, x,
  rowLabel = "Category", note, empty = "No data available.", extra = [] }: {
  title: string; data: Point[]; series: Series[]; unit?: keyof typeof formatters; line?: boolean; stacked?: boolean;
  x?: { key: string; suffix?: string }; rowLabel?: string; note?: string; empty?: string; extra?: Series[];
}) {
  const heading = useId();
  const format = formatters[unit];
  const Chart = line ? LineChart : BarChart;
  const shortLabel = (value: string | number) => {
    const label = String(value);
    if (x) return `${label}${x.suffix ?? ""}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(label)) return label.slice(5);
    return label.length <= 18 ? label : `${label.slice(0, 17)}…`;
  };
  const columns = [...series, ...extra];
  return <section className="panel chart-panel" aria-labelledby={heading}>
    <h3 id={heading}>{title}</h3>
    {note && <p className="calc-note">{note}</p>}
    {data.length ? <>
      {series.length > 1 && <ul className="analytics-legend">{series.map((item, index) =>
        <li key={item.key}><i aria-hidden="true" style={{ backgroundColor: colors[index] }}/>{item.label}</li>)}</ul>}
      <div className="chart-plot">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <Chart data={data} accessibilityLayer aria-label={title} margin={{ top: 12, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)"/>
            <XAxis dataKey={x?.key ?? "label"} type={x ? "number" : "category"} domain={x ? ["dataMin", "dataMax"] : undefined}
              tick={{ fill: "var(--muted)", fontSize: 11 }} tickFormatter={shortLabel} minTickGap={14} tickLine={false} stroke="var(--border)"/>
            <YAxis width={57} allowDecimals={unit === "duration"} tickCount={5} stroke="var(--border)" tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }} tickFormatter={format} domain={[0, "auto"]}/>
            <Tooltip contentStyle={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: 8, color: "var(--ink)" }}
              itemStyle={{ color: "var(--ink)" }} cursor={{ fill: "var(--surface-soft)", stroke: "var(--muted)" }}
              labelFormatter={value => x ? shortLabel(String(value ?? "")) : value}
              formatter={value => typeof value === "number" ? format(value) : value}/>
            {series.map(({ key, label }, index) => line ?
              <Line key={key} dataKey={key} name={label} stroke={colors[index]} strokeWidth={2.5} strokeDasharray={index ? "5 4" : undefined}
                dot={data.length < 2} isAnimationActive={false}/> :
              <Bar key={key} dataKey={key} name={label} fill={colors[index]} stackId={stacked ? "total" : undefined}
                maxBarSize={48} radius={stacked ? undefined : [4, 4, 0, 0]} isAnimationActive={false}/>)}
          </Chart>
        </ResponsiveContainer>
      </div>
      <details className="chart-data"><summary>View chart data</summary>
        <div className="analytics-table-wrap" role="region" aria-label={`${title} data`} tabIndex={0}>
          <table><caption className="sr-only">{title}</caption><thead><tr><th scope="col">{rowLabel}</th>
            {columns.map(item => <th scope="col" key={item.key}>{item.label}</th>)}</tr></thead>
            <tbody>{data.map((point, index) => <tr key={`${point.label}-${index}`}><th scope="row">{point.label}</th>
              {columns.map(({ key }) => {
                const value = point[key];
                const display = typeof value === "number" && unit === "duration" && series.some(item => item.key === key)
                  ? format(value) : value?.toLocaleString() ?? "Unavailable";
                return <td key={key}>{display}</td>;
              })}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </> : <p className="calc-note chart-empty">{empty}</p>}
  </section>;
}
