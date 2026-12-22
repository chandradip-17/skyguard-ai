"use client";
import { AlertTriangle, CheckCircle2, CircleAlert, OctagonAlert, RotateCw, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useT } from "@/lib/hooks";
import type { Level } from "@/lib/risk/engine";
import { LEVEL_VAR } from "@/lib/risk/ui";
import { BTN, btn, cx } from "./cls";

export { btn, cx };

export function Button({ variant = "quiet", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BTN }) {
  return <button type="button" {...p} className={btn(variant, className)} />;
}
export function ButtonLink({ href, variant = "quiet", className, children }: { href: string; variant?: keyof typeof BTN; className?: string; children: ReactNode }) {
  return <Link href={href} className={btn(variant, className)}>{children}</Link>;
}

export function Panel({ title, aside, children, className, id }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("glass min-w-0 p-5 sm:p-6", className)}>
      {(title || aside) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {children && <p className="mt-1.5 text-ink-2">{children}</p>}
      </div>
      {aside}
    </header>
  );
}

const LEVEL_ICON: Record<Level, LucideIcon> = { LOW: CheckCircle2, MODERATE: CircleAlert, HIGH: AlertTriangle, EXTREME: OctagonAlert };
export function LevelBadge({ level, big }: { level: Level; big?: boolean }) {
  const t = useT();
  const Icon = LEVEL_ICON[level];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border font-semibold text-ink", big ? "px-4 py-1.5 text-base" : "px-2.5 py-0.5 text-sm")}
      style={{ borderColor: `color-mix(in srgb, ${LEVEL_VAR[level]} 55%, transparent)`, backgroundColor: `color-mix(in srgb, ${LEVEL_VAR[level]} 16%, transparent)` }}>
      <Icon aria-hidden className={big ? "size-5" : "size-4"} style={{ color: LEVEL_VAR[level] }} />
      {t(`level.${level}`)}
    </span>
  );
}

const KIND = {
  analysis: "The latest model estimate of conditions now, not a station reading",
  forecast: "Model output about the future",
  derived: "Calculated by this app from forecast values. Not an official warning and not validated",
  official: "Issued by a government or intergovernmental service",
  history: "Reconstructed past weather, not a forecast",
  hypothetical: "A what-if scenario. This is not a forecast",
  demo: "Sample content for demonstration only",
  radar: "Measured by weather radar",
  satellite: "Measured from orbit",
} as const;
export type Kind = keyof typeof KIND;
/** Every figure on screen says what kind of data it is. */
export function KindTag({ kind }: { kind: Kind }) {
  const t = useT();
  const loud = kind === "hypothetical" || kind === "demo";
  return (
    <span title={KIND[kind]} className={cx("inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium", loud ? "bg-moderate text-on-sky" : kind === "official" ? "bg-ink text-on-sky" : "bg-raised text-ink-2")}>
      {t(`kind.${kind}`)}
    </span>
  );
}

export function Segmented<V extends string>({ value, onChange, options, label, className }: { value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode }[]; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // On a narrow screen the chosen option can sit outside the visible part of the row.
  useEffect(() => {
    const row = box.current;
    const on = row?.querySelector("[aria-pressed=true]")?.getBoundingClientRect();
    if (!row || !on) return;
    const r = row.getBoundingClientRect();
    if (on.right > r.right || on.left < r.left) row.scrollLeft += on.left - r.left - (r.width - on.width) / 2;
  }, [value]);
  return (
    <div ref={box} role="group" aria-label={label} className={cx("no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-line bg-bg/60 p-1", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cx("min-h-9 whitespace-nowrap rounded-[9px] px-3 text-sm active:bg-raised", o.value === value ? "bg-raised font-medium text-ink" : "text-ink-2 hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={cx("flex min-h-11 items-center justify-between gap-4 py-2", disabled ? "opacity-50" : "cursor-pointer")}>
      <span><span className="block">{label}</span>{hint && <span className="block text-sm text-ink-3">{hint}</span>}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className={cx("relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan", checked ? "border-sky bg-sky" : "border-line-strong bg-raised")}>
        <span className={cx("absolute left-1 top-1 size-[18px] rounded-full transition-transform duration-150", checked ? "translate-x-5 bg-on-sky" : "bg-ink-2")} />
      </span>
    </label>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cx("animate-shimmer rounded-panel bg-raised/60", className)} />;

export function ErrorState({ message, retry, className }: { message: string; retry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cx("glass flex flex-col items-start gap-3 p-6", className)}>
      <CircleAlert aria-hidden className="size-7 text-moderate" />
      <p className="text-lg font-semibold">This data did not load</p>
      <p className="max-w-prose text-ink-2">{message}</p>
      {retry && <Button onClick={retry}><RotateCw aria-hidden className="size-4" />Try again</Button>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="mb-1 grid size-14 place-items-center rounded-full border border-line bg-raised"><Icon aria-hidden className="size-6 text-cyan" /></span>
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="max-w-md text-ink-2">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export const inputCls = "min-h-11 w-full rounded-control border border-line-strong bg-bg/70 px-3.5 text-ink placeholder:text-ink-3 hover:border-ink-3 focus:border-sky disabled:opacity-50";

export function Out({ href, children }: { href: string; children: ReactNode }) {
  const internal = href.startsWith("/");
  const cls = "text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-cyan";
  return internal ? <Link href={href} className={cls}>{children}</Link> : <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{children}</a>;
}
