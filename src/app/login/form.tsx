"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, inputCls } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

type Mode = "in" | "up" | "forgot" | "new";
const COPY: Record<Mode, { title: string; go: string }> = {
  in: { title: "Sign in", go: "Sign in" },
  up: { title: "Create an account", go: "Create account" },
  forgot: { title: "Reset your password", go: "Send reset link" },
  new: { title: "Choose a new password", go: "Save password" },
};
const explain = (m: string) => {
  if (/invalid login/i.test(m)) return "That email and password do not match an account.";
  if (/not confirmed/i.test(m)) return "Confirm your email first. Check your inbox for the link.";
  if (/already registered|already exists/i.test(m)) return "That email already has an account. Sign in instead.";
  if (/session missing|session_not_found|jwt expired/i.test(m)) return "This reset link has expired. Go back and ask for a new one.";
  if (/not authorized|sending .*email/i.test(m)) return "The confirmation email could not be sent to that address. The site owner needs to finish the email setup.";
  if (/signups? not allowed|signups? (are )?disabled/i.test(m)) return "New accounts are closed at the moment.";
  if (/rate limit|too many/i.test(m)) return "Too many attempts. Wait a few minutes and try again.";
  if (/password/i.test(m)) return m;
  if (/fetch|network|timeout/i.test(m)) return "The account service could not be reached. Try again.";
  return "That did not work. Check your details and try again.";
};

/** Why an email link brought the visitor here. Only these fixed texts are ever shown. */
const NOTICES: Record<string, string> = {
  expired: "That link has expired or was already used. Sign in, or ask for a new one.",
  elsewhere: "This browser could not finish signing you in from that link. If you have just confirmed your email, sign in below.",
  "reset-elsewhere": "Open the reset link in the same browser where you asked for it, or ask for a new one here.",
};

export function LoginForm() {
  const router = useRouter();
  const query = useSearchParams();
  const notice = NOTICES[query.get("notice") ?? ""] ?? "";
  const [mode, setMode] = useState<Mode>(query.get("mode") === "new" ? "new" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice);
  const [done, setDone] = useState("");

  if (!supabase) {
    return (
      <div className="glass p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Accounts are not set up here</h1>
        <p className="mt-2 text-ink-2">This copy of SKYGUARD has no database connected. Everything except account sync and shared reports works as a guest, and your settings stay on this device.</p>
        <ButtonLink href="/overview" variant="primary" className="mt-6 w-full">Continue as a guest</ButtonLink>
        <p className="mt-5 text-sm text-ink-3">Running it yourself? Add the two Supabase values from .env.example and apply the migration. The README has the steps.</p>
      </div>
    );
  }
  const db = supabase;
  const swap = (m: Mode) => { setMode(m); setError(""); setDone(""); setPassword(""); };

  const submit = async () => {
    setBusy(true); setError(""); setDone("");
    const back = `${location.origin}/auth/callback`;
    try {
      if (mode === "in") {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return router.push("/overview");
      }
      if (mode === "up") {
        const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: back } });
        if (error) throw error;
        if (data.session) return router.push("/overview");
        setDone("Check your inbox and open the link to finish. If you already have an account, sign in instead.");
      } else if (mode === "forgot") {
        const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${back}?next=password` });
        if (error) throw error;
        setDone("If that address has an account, a reset link is on its way.");
      } else {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        return router.push("/overview");
      }
    } catch (e) { setError(explain((e as Error).message)); }
    setBusy(false);
  };

  return (
    <div className="glass p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">{COPY[mode].title}</h1>
      <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {mode !== "new" && <div><label htmlFor="email" className="mb-1.5 block">Email</label><input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></div>}
        {mode !== "forgot" && <div><label htmlFor="pw" className="mb-1.5 block">Password</label><input id="pw" type="password" required minLength={mode === "in" ? undefined : 8} autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />{mode !== "in" && <p className="mt-1 text-sm text-ink-3">At least 8 characters.</p>}</div>}
        {error && <p role="alert" className="text-moderate">{error}</p>}
        {done && <p role="status" className="text-ink-2">{done}</p>}
        <Button type="submit" variant="primary" disabled={busy} className="w-full">{busy ? "One moment" : COPY[mode].go}</Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        {mode === "in" ? <><Button variant="ghost" onClick={() => swap("up")}>Create an account</Button><Button variant="ghost" onClick={() => swap("forgot")}>Forgot password</Button></> : <Button variant="ghost" onClick={() => swap("in")}>Back to sign in</Button>}
      </div>
      <div className="mt-4 border-t border-line pt-5"><ButtonLink href="/overview" className="w-full">Continue as a guest</ButtonLink></div>
    </div>
  );
}
