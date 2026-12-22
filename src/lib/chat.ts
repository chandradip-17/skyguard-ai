"use client";
import { create } from "zustand";
import { useStore } from "./store";

export interface Message { id: number; role: "user" | "assistant"; text: string; place?: string; engine?: "claude" | "rules"; note?: string; state?: "thinking" | "writing" | "stopped" | "failed" }
interface Chat { messages: Message[]; abort: AbortController | null }

/** Kept in memory only, so a conversation survives moving between pages but not a reload. */
export const useChat = create<Chat>()(() => ({ messages: [], abort: null }));

let next = 1;

export async function ask(question: string) {
  const text = question.trim();
  const { place, lang, profile, units } = useStore.getState();
  if (!text || !place || useChat.getState().abort) return;
  const history = useChat.getState().messages.filter((m) => m.text && !m.state).slice(-10).map((m) => ({ role: m.role, text: m.text.slice(0, 4000) }));
  const abort = new AbortController();
  const id = ++next;
  useChat.setState((s) => ({ abort, messages: [...s.messages, { id: ++next, role: "user", text }, { id, role: "assistant", text: "", place: place.name, state: "thinking" }] }));
  const patch = (p: Partial<Message>) => useChat.setState((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) }));
  let out = "";
  try {
    const res = await fetch("/api/assistant", {
      method: "POST", signal: abort.signal, headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: text, history, lang, profile, units, place: { name: place.name.slice(0, 80), admin: place.admin?.slice(0, 80), countryCode: place.countryCode, lat: place.lat, lon: place.lon } }),
    });
    if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? "SKY AI did not answer. Try again.");
    patch({ engine: res.headers.get("x-sky-engine") === "claude" ? "claude" : "rules", note: res.headers.get("x-sky-note") ?? undefined });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out += value;
      patch({ text: out, state: "writing" });
    }
    patch({ state: undefined });
  } catch (e) {
    if (abort.signal.aborted) patch({ state: "stopped" });
    else patch({ state: "failed", text: out || (e instanceof TypeError ? "You seem to be offline. Check your connection and try again." : (e as Error).message) });
  }
  if (useChat.getState().abort === abort) useChat.setState({ abort: null });
}
export const stop = () => useChat.getState().abort?.abort();
export const clearChat = () => { stop(); useChat.setState({ messages: [], abort: null }); };
