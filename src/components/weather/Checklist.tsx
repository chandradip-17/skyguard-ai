"use client";
import { useState } from "react";
import { useT } from "@/lib/hooks";
import type { Key } from "@/lib/i18n";
import type { RiskReport } from "@/lib/risk/engine";
import { precautions } from "@/lib/risk/explain";
import { Button, Out, Panel } from "../ui";

const KIT = [
  "Charge phones and power banks", "Store drinking water: about 4 litres per person per day", "Pack medicines, glasses and a first aid kit", "Keep ID, insurance and medical papers in a waterproof bag",
  "Have a torch, spare batteries and a battery radio", "Agree on a meeting place and an out-of-town contact", "Write down local emergency numbers", "Plan for pets, older relatives and anyone who needs help to move",
];
const KEY = "skyguard-checklist";

/** Emergency preparation: steps for the hazards that are active now, then a kit for any emergency. */
export function Checklist({ risk }: { risk: RiskReport }) {
  const t = useT();
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } });
  const save = (d: string[]) => { setDone(d); localStorage.setItem(KEY, JSON.stringify(d)); };
  const active = risk.hazards.filter((h) => h.available && h.score >= 25).slice(0, 3);
  const groups = [...active.map((h) => ({ title: t(`hazard.${h.id}` as Key), items: ([1, 2, 3] as const).map((n, i) => ({ id: `${h.id}.${n}`, text: precautions(h, t)[i] })) })), { title: "Ready for any emergency", items: KIT.map((text, i) => ({ id: `kit.${i}`, text })) }];
  const total = groups.flatMap((g) => g.items);
  const count = total.filter((i) => done.includes(i.id)).length;
  return (
    <Panel title="Preparation checklist" aside={<span className="tnum text-sm text-ink-2">{count} of {total.length} done</span>}>
      <p className="mb-4 max-w-3xl text-ink-2">{active.length ? "Steps for the risks above Low come first." : "No risk is above Low now, which is the best time to prepare."} Your ticks stay on this device.</p>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
        {groups.map((g) => (
          <fieldset key={g.title}><legend className="mb-1 font-semibold">{g.title}</legend>
            {g.items.map((i) => <label key={i.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg py-2"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-sky" checked={done.includes(i.id)} onChange={(e) => save(e.target.checked ? [...done, i.id] : done.filter((x) => x !== i.id))} /><span className={done.includes(i.id) ? "text-ink-3 line-through" : "text-ink-2"}>{i.text}</span></label>)}
          </fieldset>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-ink-3">Based on general guidance such as <Out href="https://www.ready.gov/kit">Ready.gov</Out>. Orders from your local authorities always come first.</p>{count > 0 && <Button variant="ghost" onClick={() => save([])}>Clear ticks</Button>}</div>
    </Panel>
  );
}
