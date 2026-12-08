"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { workloadSeries } from "@/lib/playlist-analytics";
import type { StudyDay } from "@/lib/study-plan";

const DataChart = dynamic(() => import("./data-chart").then(module => module.DataChart), {
  ssr: false, loading: () => <p role="status" className="calc-note">Loading workload chart…</p>,
});

export function WorkloadChart({ days }: { days: readonly StudyDay[] }) {
  const data = useMemo(() => workloadSeries(days), [days]);
  return <DataChart title="Daily study workload" rowLabel="Study date" data={data} stacked series={[
    { key: "watching", label: "Watching" }, { key: "learning", label: "Notes, practice and revision" }, { key: "breaks", label: "Breaks" },
  ]}/>;
}
