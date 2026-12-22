"use client";
import { ArrowUp, Eraser, Sparkles, Square } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Rich } from "@/components/chat/Rich";
import { Button, cx, inputCls, LevelBadge, Out, Panel, Skeleton } from "@/components/ui";
import { ask, clearChat, stop, useChat, type Message } from "@/lib/chat";
import { useFmt, useOfficialAlerts, useStatus, useT, useWeather } from "@/lib/hooks";
import { DICTS, LANGS, type Key, type Lang } from "@/lib/i18n";
import { PROFILES } from "@/lib/advice/advice";
import { useStore } from "@/lib/store";

const QUESTIONS: Key[] = ["q.day", "q.umbrella", "q.travel", "q.commute", "q.heat", "q.farm"];
let asked = "";

export function Assistant() {
  const t = useT();
  const { place, lang, profile, set } = useStore();
  const { messages, abort } = useChat();
  const status = useStatus();
  const q = useSearchParams().get("q");
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);

  // Links may only start one of the fixed questions, never free text.
  useEffect(() => {
    if (!q || !place || !(q in DICTS.en) || !q.startsWith("q.")) return;
    const tag = `${q}:${place.id}`;
    if (asked === tag) return;
    asked = tag;
    void ask(t(q as Key));
  }, [q, place, t]);

  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: "nearest" }); }, [messages.length, last?.text.length, last?.state]);

  const send = () => { if (!text.trim() || abort || !place) return; void ask(text); setText(""); };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <section aria-label="Conversation with SKY AI" className="glass flex min-h-[calc(100dvh-13rem)] min-w-0 flex-col lg:h-[calc(100dvh-9rem)] lg:min-h-0">
        <header className="flex items-center gap-3 border-b border-line p-4 sm:px-6">
          <span className="grid size-10 place-items-center rounded-full bg-sky text-on-sky"><Sparkles aria-hidden className="size-5" /></span>
          <div className="min-w-0 flex-1"><h1 className="text-lg font-semibold leading-tight">SKY AI</h1><p className="truncate text-sm text-ink-2">{status ? (status.ai ? "Claude, answering from the live data for " : "Built-in rules, answering from the live data for ") : "Answering for "}{place?.name ?? "your place"}</p></div>
          {messages.length > 0 && <Button variant="ghost" onClick={() => { asked = ""; clearChat(); }}><Eraser aria-hidden className="size-4" /><span className="max-sm:sr-only">Clear</span></Button>}
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6" role="log" aria-label="Messages" tabIndex={0} aria-live="polite" aria-busy={!!abort}>
          {messages.length === 0 && (
            <div className="flex h-full flex-col justify-end gap-5">
              <div><p className="font-display text-2xl font-semibold sm:text-3xl">What do you need to decide?</p><p className="mt-2 max-w-xl text-ink-2">Ask in your own words. If the live data does not cover it, SKY AI says so instead of guessing.</p></div>
              <div className="grid gap-2 sm:grid-cols-2">{QUESTIONS.map((k) => <button key={k} type="button" disabled={!place} onClick={() => void ask(t(k))} className="min-h-12 rounded-2xl border border-line px-4 py-3 text-left transition-colors duration-150 hover:border-sky hover:bg-raised/60">{t(k)}</button>)}</div>
            </div>
          )}
          {messages.map((m) => <Bubble key={m.id} m={m} />)}
          <div ref={end} />
        </div>

        <form className="border-t border-line p-3 sm:p-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div className="flex items-end gap-2">
            <label htmlFor="ask" className="sr-only">Your question</label>
            <textarea id="ask" rows={1} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about the next few days"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} className={cx(inputCls, "max-h-40 resize-none py-2.5 [field-sizing:content]")} />
            {abort ? <button type="button" onClick={stop} aria-label="Stop answering" className="grid size-11 shrink-0 place-items-center rounded-control border border-line-strong bg-raised hover:border-sky"><Square className="size-4 fill-current" /></button>
              : <button type="submit" disabled={!text.trim() || !place} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-control bg-sky text-on-sky hover:bg-cyan disabled:opacity-40"><ArrowUp className="size-5" /></button>}
          </div>
          {messages.length > 0 && !abort && <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">{QUESTIONS.map((k) => <button key={k} type="button" onClick={() => void ask(t(k))} className="min-h-9 shrink-0 rounded-full border border-line px-3.5 text-sm text-ink-2 hover:border-sky hover:text-ink">{t(k)}</button>)}</div>}
        </form>
      </section>

      <div className="space-y-5">
        <Panel title="Answer settings">
          <label className="block text-sm text-ink-2" htmlFor="lang">Language</label>
          <select id="lang" value={lang} onChange={(e) => set({ lang: e.target.value as Lang })} className={cx(inputCls, "mt-1.5")}>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
          <label className="mt-4 block text-sm text-ink-2" htmlFor="prof">Answer as if I am</label>
          <select id="prof" value={profile} onChange={(e) => set({ profile: e.target.value as typeof profile })} className={cx(inputCls, "mt-1.5")}>{PROFILES.map((p) => <option key={p} value={p}>{t(`profile.${p}`)}</option>)}</select>
        </Panel>
        <Knows />
      </div>
    </div>
  );
}

/** The exact inputs behind the answers, so a reader can check them. */
function Knows() {
  const t = useT();
  const place = useStore((s) => s.place);
  const { bundle: b, risk } = useWeather(place);
  const alerts = useOfficialAlerts(place).data;
  const f = useFmt(b?.timezone);
  if (!b || !risk) return <Skeleton className="h-60" />;
  const near = alerts?.alerts.filter((a) => a.relevance !== "country").length;
  return (
    <Panel title="What it can see">
      <dl className="space-y-3 text-sm">
        <div><dt className="text-ink-3">Forecast</dt><dd>Fetched at {f.time(b.fetchedAt)} for {place!.name}</dd></div>
        <div><dt className="text-ink-3">Top SKYGUARD estimate</dt><dd className="mt-1 flex flex-wrap items-center gap-2">{t(`hazard.${risk.top.id}` as Key)} <LevelBadge level={risk.level} /></dd></div>
        <div><dt className="text-ink-3">Official warnings nearby</dt><dd>{near === undefined ? "Checking" : near || "None in the feeds checked"}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-ink-3">SKY AI can make mistakes. <Out href="/alerts">Check the evidence</Out> before you act on it.</p>
    </Panel>
  );
}

function Bubble({ m }: { m: Message }) {
  if (m.role === "user") return <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-raised px-4 py-2.5">{m.text}</div>;
  return (
    <div className="max-w-2xl">
      {m.state === "thinking" ? <p role="status" className="flex items-center gap-2 text-ink-2"><span aria-hidden className="size-2.5 animate-pulse rounded-full bg-cyan" />Reading the data for {m.place}</p> : m.state === "failed" ? <p role="alert" className="text-ink-2">{m.text}</p> : <Rich text={m.text} />}
      {m.state === "stopped" && <p className="mt-2 text-sm text-ink-3">Stopped. This answer is not complete.</p>}
      {m.engine && !m.state && <p className="mt-3 text-sm text-ink-3">{m.engine === "claude" ? `Written by Claude from live data for ${m.place}.` : `Written by the built-in rules engine from live data for ${m.place}. ${m.note ?? ""}`}</p>}
    </div>
  );
}
