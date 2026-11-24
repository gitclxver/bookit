import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { DashboardStat } from "@/types";

interface StatCardProps {
  stat: DashboardStat;
  icon: LucideIcon;
}

export default function StatCard({ stat, icon: Icon }: StatCardProps) {
  const isPositive = stat.trend === "up";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{stat.title}</p>

        <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
          <Icon size={20} />
        </div>
      </div>

      <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
        {stat.value}
      </h2>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`flex items-center text-xs font-semibold ${
            stat.trend === "neutral"
              ? "text-slate-500"
              : isPositive
                ? "text-emerald-600"
                : "text-red-600"
          }`}
        >
          {stat.trend === "neutral" ? null : isPositive ? (
            <ArrowUpRight size={15} />
          ) : (
            <ArrowDownRight size={15} />
          )}
          {stat.change}
        </span>

        <span className="text-xs text-slate-400">{stat.description}</span>
      </div>
    </div>
  );
}
