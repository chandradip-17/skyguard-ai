import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { Skeleton } from "@/components/ui";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function Page() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-4 py-10">
      <Link href="/" aria-label="SKYGUARD AI home" className="w-fit rounded-control"><Logo /></Link>
      <Suspense fallback={<Skeleton className="h-96" />}><LoginForm /></Suspense>
    </main>
  );
}
