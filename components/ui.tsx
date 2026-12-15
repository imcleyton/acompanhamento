import type { HTMLAttributes, ReactNode } from "react";
import { pillarColor, type Pillar, type Status } from "@/lib/mock";

export function Card({ children, className = "", ...rest }: { children: ReactNode; className?: string } & HTMLAttributes<HTMLElement>) {
  return (
    <section className={`card ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function CardTitle({ title, hint }: { title: string; hint?: ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-[20px] leading-[26px]">{title}</h2>
      {hint && <span className="label text-right">{hint}</span>}
    </div>
  );
}

export function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card flex flex-col gap-1 !p-5">
      <span className="label">{label}</span>
      <span className="num">{value}</span>
      {note && <span className="text-sm leading-5 text-body">{note}</span>}
    </div>
  );
}

const statusMap: Record<Status, { label: string; cls: string }> = {
  "no-ritmo": { label: "No ritmo", cls: "chip-success" },
  "em-risco": { label: "Em risco", cls: "chip-warning" },
  atrasado: { label: "Atrasado", cls: "chip-danger" },
  concluido: { label: "Concluído", cls: "chip-accent" },
  planejado: { label: "Planejado", cls: "" },
};

export function StatusChip({ status }: { status: Status }) {
  const s = statusMap[status];
  return <span className={`chip ${s.cls}`}>{s.label}</span>;
}

export function PillarTag({ pillar }: { pillar: Pillar }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-body">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: pillarColor[pillar] }} />
      {pillar}
    </span>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const v = Math.min(100, Math.max(0, value));
  return (
    <div className="bar" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function Ring({ value, size = 120, caption }: { value: number; size?: number; caption?: string }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(v)}% ${caption ?? ""}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: "var(--raised)" }} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(c * v) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ stroke: "var(--accent)" }}
        />
      </svg>
      <span className="absolute font-heading text-[28px] font-medium leading-8 text-ink">{Math.round(v)}%</span>
    </div>
  );
}
