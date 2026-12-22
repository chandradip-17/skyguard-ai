"use client";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { DEMO, enterStep } from "@/lib/demo";
import { useStore } from "@/lib/store";
import { Button } from "../ui";

/** Guided walk-through for judges. Works without an account. */
export function DemoGuide() {
  const step = useStore((s) => s.demoStep);
  const router = useRouter();
  if (step === null || !DEMO[step]) return null;
  const d = DEMO[step];
  const go = (i: number) => router.push(enterStep(i));
  const end = () => useStore.setState({ demoStep: null, showDemoReports: false });
  return (
    <section aria-label="Guided demo" className="fixed inset-x-3 bottom-20 z-50 rounded-2xl border border-line-strong bg-surface p-4 shadow-2xl shadow-black/60 sm:left-auto sm:right-5 sm:w-96 lg:bottom-5">
      <div className="flex items-start justify-between gap-3">
        <p className="tnum text-sm text-ink-3">Guided demo, step {step + 1} of {DEMO.length}</p>
        <button type="button" onClick={end} aria-label="End the demo" className="-mr-1 -mt-1 grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-raised hover:text-ink"><X className="size-4" /></button>
      </div>
      <div aria-live="polite"><h2 className="mt-1 text-lg font-semibold">{d.title}</h2><p className="mt-1 text-sm text-ink-2">{d.say}</p></div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}><ArrowLeft aria-hidden className="size-4" />Back</Button>
        <div aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full origin-left bg-sky transition-transform duration-200" style={{ transform: `scaleX(${(step + 1) / DEMO.length})` }} /></div>
        {step < DEMO.length - 1 ? <Button variant="primary" onClick={() => go(step + 1)}>Next<ArrowRight aria-hidden className="size-4" /></Button> : <Button variant="primary" onClick={end}>Finish</Button>}
      </div>
    </section>
  );
}
