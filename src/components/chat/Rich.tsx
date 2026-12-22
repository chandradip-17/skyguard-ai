import type { ReactNode } from "react";

const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={i} className="font-semibold text-ink">{p.slice(2, -2)}</strong> : p.replaceAll("**", "")));

/** Paragraphs, bold and lists only. Text is rendered by React, so model output can never become markup. */
export function Rich({ text }: { text: string }) {
  const blocks: { list: "ul" | "ol" | null; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/^#{1,6}\s+(.+)$/, "**$1**");
    if (!line) { blocks.push({ list: null, lines: [] }); continue; }
    const list = /^[-*•]\s+/.test(line) ? "ul" : /^\d+[.)]\s+/.test(line) ? "ol" : null;
    const body = list ? line.replace(/^([-*•]|\d+[.)])\s+/, "") : line;
    const last = blocks.at(-1);
    if (last && last.list === list && last.lines.length) last.lines.push(body);
    else blocks.push({ list, lines: [body] });
  }
  return (
    <div className="space-y-3 text-ink-2">
      {blocks.filter((b) => b.lines.length).map((b, i) => {
        if (!b.list) return <p key={i}>{b.lines.map((l, j) => <span key={j}>{j > 0 && <br />}{inline(l)}</span>)}</p>;
        const L = b.list;
        return <L key={i} className={`space-y-1.5 pl-5 marker:text-cyan ${L === "ul" ? "list-disc" : "list-decimal"}`}>{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</L>;
      })}
    </div>
  );
}
