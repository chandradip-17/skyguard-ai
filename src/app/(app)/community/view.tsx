"use client";
import { BadgeCheck, Ban, Camera, CircleHelp, Eye, MapPin, Plus, ThumbsUp, Trash2, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ReportMap } from "@/components/community/ReportMap";
import { Button, cx, EmptyState, ErrorState, inputCls, KindTag, PageHead, Panel, Segmented, Skeleton, Toggle } from "@/components/ui";
import { api, useFmt, useNow, useT, useWeather } from "@/lib/hooks";
import { haversineKm } from "@/lib/geo";
import type { Key } from "@/lib/i18n";
import { CATEGORIES, categoryLabel, coarse, CONFIRMATIONS_NEEDED, consistency, demoReports, shrink, toDataUrl } from "@/lib/reports";
import { useStore, type Report } from "@/lib/store";
import { useAuth } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { confirmReport, deleteReport, moderateReport, shareReport, useSharedReports } from "@/lib/supabase/reports";
import type { Place } from "@/lib/weather/types";

const STATUS: Record<Report["status"], { icon: LucideIcon; label: string; color: string }> = {
  unverified: { icon: CircleHelp, label: "Unverified", color: "var(--color-ink-3)" },
  corroborated: { icon: Users, label: "Confirmed by others", color: "var(--color-moderate)" },
  verified: { icon: BadgeCheck, label: "Checked by a moderator", color: "var(--color-low)" },
  rejected: { icon: Ban, label: "Rejected by a moderator", color: "var(--color-extreme)" },
};
const RADIUS_KM = 150;

export function Community() {
  const place = useStore((s) => s.place);
  return place ? <Body key={place.id} place={place} /> : <Skeleton className="h-96" />;
}

function Body({ place }: { place: Place }) {
  const now = useNow();
  const { reports: local, confirmed, showDemoReports, set } = useStore();
  const { user, role } = useAuth();
  const shared = useSharedReports(user?.id);
  const [form, setForm] = useState(false);
  const [spot, setSpot] = useState<{ lat: number; lon: number } | null>(null);
  const [filter, setFilter] = useState<"all" | "trusted" | "mine">("all");
  const [open, setOpen] = useState("");
  const [demoStatus, setDemoStatus] = useState<Record<string, Report["status"]>>({});
  const [note, setNote] = useState("");

  const all = useMemo(() => {
    const demo = showDemoReports ? demoReports(place, now).map((r) => {
      const extra = confirmed.includes(r.id) ? 1 : 0;
      const n = r.confirmations + extra;
      return { ...r, confirmations: n, status: demoStatus[r.id] ?? (r.status === "unverified" && n >= CONFIRMATIONS_NEEDED ? "corroborated" : r.status) } as Report;
    }) : [];
    return [...demo, ...local, ...(shared.data ?? [])].filter((r) => haversineKm(place.lat, place.lon, r.lat, r.lon) <= RADIUS_KM).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [showDemoReports, place, now, confirmed, demoStatus, local, shared.data]);
  const list = all.filter((r) => (filter === "mine" ? r.mine : filter === "trusted" ? r.status === "corroborated" || r.status === "verified" : r.status !== "rejected" || r.mine || role === "moderator" || r.origin === "demo"));

  const run = async (job: () => Promise<unknown>) => {
    setNote("");
    try { await job(); await shared.mutate(); } catch (e) { setNote((e as Error).message); }
  };
  const act = {
    confirm: (r: Report) => (r.origin === "shared" ? run(async () => { await confirmReport(r.id); set({ confirmed: [...confirmed, r.id] }); }) : set({ confirmed: [...confirmed, r.id] })),
    moderate: (r: Report, s: "verified" | "rejected") => (r.origin === "demo" ? setDemoStatus((d) => ({ ...d, [r.id]: s })) : run(() => moderateReport(r.id, s))),
    remove: (r: Report) => (r.origin === "shared" ? run(() => deleteReport(r.id, r.image)) : set({ reports: local.filter((x) => x.id !== r.id) })),
  };

  return (
    <>
      <PageHead title={`Community reports near ${place.name}`} aside={!form && <Button variant="primary" onClick={() => setForm(true)}><Plus aria-hidden className="size-4" />Report something</Button>}>
        What people see on the ground. These are personal reports, never official warnings.
      </PageHead>
      {!supabase && <p className="mb-5 rounded-2xl border border-line bg-surface/70 px-5 py-3.5 text-ink-2">Shared reports are off because no database is connected. Reports you add are saved on this device, and only you can see them.</p>}
      {note && <p role="alert" className="mb-5 rounded-2xl border border-moderate/60 bg-surface/70 px-5 py-3.5">{note}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <ReportMap reports={list} center={place} picked={form ? spot ?? place : null} onPick={form ? setSpot : null} onOpen={(id) => { setOpen(id); document.getElementById(`r-${id}`)?.scrollIntoView({ block: "center" }); }} />
          <p className="text-sm text-ink-3">Locations are rounded to about 1 km. The shaded ring shows that uncertainty.</p>
        </div>
        <div className="space-y-5">
          {form && <ReportForm place={place} spot={spot} setSpot={setSpot} close={() => { setForm(false); setSpot(null); }} done={() => void shared.mutate()} />}
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented label="Show" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "trusted", label: "Confirmed" }, { value: "mine", label: "Mine" }]} />
              <div className="w-56"><Toggle checked={showDemoReports} onChange={(v) => set({ showDemoReports: v })} label="Show sample reports" /></div>
            </div>
            {shared.error && <ErrorState className="mt-4" message={shared.error.message} retry={() => void shared.mutate()} />}
            {shared.isLoading ? <Skeleton className="mt-4 h-40" /> : list.length === 0 ? (
              <EmptyState icon={MapPin} title={filter === "all" ? "No reports here yet" : "Nothing matches this filter"} action={filter === "all" && !form && <Button onClick={() => setForm(true)}>Add the first report</Button>}>
                {filter === "all" ? "Nobody has reported a hazard in this area in the last two weeks. That does not mean there is none." : "Try showing all reports."}
              </EmptyState>
            ) : (
              <ul className="mt-2 divide-y divide-line">{list.map((r) => <Item key={r.id} r={r} open={open === r.id} setOpen={(v) => setOpen(v ? r.id : "")} confirmed={confirmed.includes(r.id)} canConfirm={!r.mine && (r.origin === "demo" || !!user)} canModerate={r.origin === "demo" || (role === "moderator" && r.origin === "shared")} act={act} />)}</ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

interface Act { confirm: (r: Report) => void; moderate: (r: Report, s: "verified" | "rejected") => void; remove: (r: Report) => void }

function Item({ r, open, setOpen, confirmed, canConfirm, canModerate, act }: { r: Report; open: boolean; setOpen: (v: boolean) => void; confirmed: boolean; canConfirm: boolean; canModerate: boolean; act: Act }) {
  const f = useFmt(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const s = STATUS[r.status];
  return (
    <li id={`r-${r.id}`} className={cx("py-5", open && "-mx-3 rounded-2xl bg-raised/40 px-3")}>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{categoryLabel(r.category)}</p>{r.origin === "demo" ? <KindTag kind="demo" /> : r.origin === "device" && <span className="text-sm text-ink-3">Only on this device</span>}</div>
      <p className="mt-1 text-ink-2">{r.description}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- user photos come from data URLs or Supabase storage and are already resized */}
      {r.image && <img src={r.image} alt={`Photo sent with this ${categoryLabel(r.category).toLowerCase()} report`} loading="lazy" className="mt-3 max-h-64 rounded-2xl border border-line" />}
      <p className="mt-2 text-sm text-ink-3">Near {r.area}, {f.dateTime(Date.parse(r.createdAt))}</p>
      <p className="mt-2 flex items-center gap-2 text-sm"><s.icon aria-hidden className="size-4" style={{ color: s.color }} />{s.label}{r.confirmations > 0 && `, ${r.confirmations} ${r.confirmations === 1 ? "person has" : "people have"} seen it too`}</p>
      {open && <Consistency r={r} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setOpen(!open)} aria-expanded={open}><Eye aria-hidden className="size-4" />{open ? "Hide the check" : "Compare with weather data"}</Button>
        {canConfirm && r.status !== "rejected" && <Button onClick={() => act.confirm(r)} disabled={confirmed}><ThumbsUp aria-hidden className="size-4" />{confirmed ? "You confirmed this" : "I see this too"}</Button>}
        {canModerate && r.status !== "verified" && <Button onClick={() => act.moderate(r, "verified")}><BadgeCheck aria-hidden className="size-4" />Verify</Button>}
        {canModerate && r.status !== "rejected" && <Button onClick={() => act.moderate(r, "rejected")}><Ban aria-hidden className="size-4" />Reject</Button>}
        {r.mine && <Button variant="ghost" onClick={() => { if (confirm("Delete this report? This cannot be undone.")) act.remove(r); }}><Trash2 aria-hidden className="size-4" />Delete</Button>}
      </div>
      {canModerate && r.origin === "demo" && open && <p className="mt-2 text-sm text-ink-3">Verify and Reject are open to everyone on sample reports. On real ones only moderators see them.</p>}
    </li>
  );
}

function Consistency({ r }: { r: Report }) {
  const t = useT();
  const { bundle, error } = useWeather({ id: r.id, name: r.area, lat: r.lat, lon: r.lon });
  if (error) return <p className="mt-3 text-sm text-ink-2">{error.message}</p>;
  if (!bundle) return <Skeleton className="mt-3 h-12 rounded-control" />;
  const c = consistency(r, bundle);
  const h = c.hazard && `${t(`hazard.${c.hazard.id}` as Key).toLowerCase()} at ${t(`level.${c.hazard.level}`).toLowerCase()}`;
  return <p role="status" className="mt-3 border-l-2 border-line-strong pl-3 text-sm text-ink-2">{c.state === "match" ? `The weather model fits this report: ${h} around that time.` : c.state === "weak" ? `The weather model shows little sign of this: ${h} around that time. Local events often escape a model, so this does not make the report false.` : "There is no model data for that time or type of report, so nothing can be compared."}</p>;
}

function ReportForm({ place, spot, setSpot, close, done }: { place: Place; spot: { lat: number; lon: number } | null; setSpot: (s: { lat: number; lon: number }) => void; close: () => void; done: () => void }) {
  const { user } = useAuth();
  const [category, setCategory] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const at = spot ?? place;
  const share = !!(supabase && user);

  const gps = () => navigator.geolocation?.getCurrentPosition((p) => setSpot({ lat: coarse(p.coords.latitude), lon: coarse(p.coords.longitude) }), () => setError("Your position could not be read. Click the map to set the location instead."), { timeout: 10000 });
  const pick = async (f?: File) => {
    setError("");
    if (!f) return;
    setBusy(true);
    try { setFile({ file: f, url: await toDataUrl(await shrink(f, 640, 0.7)) }); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const submit = async () => {
    const description = text.trim().replace(/\s+/g, " ");
    if (!category) return setError("Choose what you are reporting.");
    if (description.length < 10) return setError("Describe what you see in at least 10 characters.");
    setBusy(true); setError("");
    try {
      const lat = coarse(at.lat);
      const lon = coarse(at.lon);
      const area = spot ? (await api<{ results: Place[] }>(`/api/geocode?lat=${lat}&lon=${lon}`).catch(() => null))?.results[0]?.name ?? place.name : place.name;
      const r = { category, description, lat, lon, area: area.slice(0, 80) };
      if (share) { await shareReport(user.id, r, file && await shrink(file.file, 1280, 0.8)); done(); }
      else {
        const before = useStore.getState().reports;
        try { useStore.setState({ reports: [{ ...r, id: crypto.randomUUID(), createdAt: new Date().toISOString(), image: file?.url ?? null, status: "unverified" as const, confirmations: 0, mine: true, origin: "device" as const }, ...before].slice(0, 20) }); }
        catch { useStore.setState({ reports: before }); throw new Error("This browser has no room left for the photo. Remove it or delete an older report."); }
      }
      close();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Panel title="New report" aside={<button type="button" onClick={close} aria-label="Close the form" className="grid size-10 place-items-center rounded-control text-ink-2 hover:bg-raised hover:text-ink"><X className="size-5" /></button>}>
      <p className="mb-4 text-ink-2">In danger right now? Call your local emergency number first. Nobody monitors this form.</p>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div><label htmlFor="cat" className="mb-1.5 block font-medium">What is happening?</label><select id="cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}><option value="" disabled>Choose a type</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
        <div><label htmlFor="desc" className="mb-1.5 block font-medium">What do you see?</label><textarea id="desc" rows={3} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} className={cx(inputCls, "py-2.5")} aria-describedby="desc-h" /><p id="desc-h" className="mt-1 text-sm text-ink-3">Leave out names, phone numbers and number plates. {text.length} of 400.</p></div>
        <div><p className="mb-1.5 font-medium">Where?</p><div className="flex flex-wrap items-center gap-3"><p className="tnum text-ink-2">{coarse(at.lat).toFixed(2)}, {coarse(at.lon).toFixed(2)}{!spot && ` (${place.name})`}</p><Button onClick={gps}><MapPin aria-hidden className="size-4" />Use my position</Button></div><p className="mt-1 text-sm text-ink-3">Or click the map. It is rounded to about 1 km.</p></div>
        <div>
          <p className="mb-1.5 font-medium">Photo, if you have one</p>
          {file ? <div className="flex items-end gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
            <img src={file.url} alt="Your photo" className="max-h-32 rounded-xl border border-line" /><Button variant="ghost" onClick={() => setFile(null)}>Remove</Button></div>
            : <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-control border border-line bg-raised px-4 text-sm hover:border-line-strong focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cyan"><Camera aria-hidden className="size-4" />Choose a photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} /></label>}
          <p className="mt-1 text-sm text-ink-3">It is resized here, which also removes its hidden location data.</p>
        </div>
        {error && <p role="alert" className="text-moderate">{error}</p>}
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving" : share ? "Share report" : "Save on this device"}</Button>{supabase && !user && <p className="text-sm text-ink-2"><Link href="/login" className="underline underline-offset-4">Sign in</Link> to share it with others.</p>}</div>
      </form>
    </Panel>
  );
}
