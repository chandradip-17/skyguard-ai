"use client";
import { BellOff, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useFmt } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import { btn, Button, EmptyState, LevelBadge } from "../ui";

export function Inbox({ close }: { close: () => void }) {
  const { inbox, set } = useStore();
  const f = useFmt(Intl.DateTimeFormat().resolvedOptions().timeZone);
  // Opening the list marks it read when it closes, so new items stay highlighted while they are being read.
  useEffect(() => () => { useStore.setState((s) => ({ inbox: s.inbox.map((n) => ({ ...n, read: true })) })); }, []);

  return (
    <div className="flex min-h-full flex-col">
      {inbox.length ? (
        <ul className="divide-y divide-line">
          {inbox.map((n) => (
            <li key={n.id} className="py-4">
              <div className="flex items-start justify-between gap-3"><p className={n.read ? "" : "font-semibold"}>{n.title}</p>{n.level && <LevelBadge level={n.level} />}</div>
              <p className="mt-1 text-sm text-ink-2">{n.body}</p>
              <p className="mt-1.5 text-sm text-ink-3">{n.place}, {f.dateTime(n.at)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={BellOff} title="Nothing to report">Changes and risks for your current and saved places appear here while SKYGUARD is open.</EmptyState>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <Link href="/settings#notifications" onClick={close} className={btn("quiet")}>Notification settings</Link>
        {inbox.length > 0 && <Button variant="ghost" onClick={() => set({ inbox: [] })}><Trash2 aria-hidden className="size-4" />Clear all</Button>}
      </div>
    </div>
  );
}
