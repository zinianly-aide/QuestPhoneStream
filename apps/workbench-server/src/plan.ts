export interface PlanProgress {
  startDate: string;
  endDate: string;
  day: number;
  totalDays: number;
  phase: 1 | 2 | 3;
  phaseName: string;
}

const PHASES = [
  { name: "收敛与可复现", untilDay: 30 },
  { name: "可靠性与多设备打通", untilDay: 60 },
  { name: "发布与商业验证", untilDay: 90 }
] as const;

export function planProgress(now: Date, start = "2026-12-25", totalDays = 90): PlanProgress {
  const startMs = Date.parse(`${start}T00:00:00+08:00`);
  const day = Math.min(totalDays, Math.max(1, Math.floor((now.getTime() - startMs) / 86_400_000) + 1));
  const phaseIndex = PHASES.findIndex((p) => day <= p.untilDay);
  const end = new Date(startMs + (totalDays - 1) * 86_400_000 + 8 * 3_600_000);
  return {
    startDate: start,
    endDate: end.toISOString().slice(0, 10),
    day,
    totalDays,
    phase: (phaseIndex + 1) as 1 | 2 | 3,
    phaseName: PHASES[phaseIndex].name
  };
}
