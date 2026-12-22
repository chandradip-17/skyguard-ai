import Link from "next/link";
import { Logo } from "@/components/Logo";
import { btn } from "@/components/cls";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-5 px-4">
      <Logo />
      <h1 className="text-4xl font-semibold">This page does not exist</h1>
      <p className="text-lg text-ink-2">The link may be old or mistyped. The weather is still where you left it.</p>
      <div className="flex flex-wrap gap-3"><Link href="/overview" className={btn("primary")}>Go to the overview</Link><Link href="/" className={btn()}>Home page</Link></div>
    </main>
  );
}
