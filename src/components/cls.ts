/** Class helpers without "use client", so server components can call them too. */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const BTN = {
  primary: "bg-sky text-on-sky font-semibold hover:bg-cyan active:bg-sky",
  quiet: "bg-raised text-ink border border-line hover:border-line-strong active:bg-surface",
  ghost: "text-ink-2 hover:text-ink hover:bg-raised active:bg-surface",
} as const;
export const btn = (v: keyof typeof BTN = "quiet", extra = "") =>
  cx("inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 text-sm transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50", BTN[v], extra);
