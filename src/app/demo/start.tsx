"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { enterStep } from "@/lib/demo";

/** A link judges can open directly. */
export function Start() {
  const router = useRouter();
  useEffect(() => { router.replace(enterStep(0)); }, [router]);
  return <main className="grid min-h-dvh place-items-center p-6"><p role="status" className="text-ink-2">Starting the guided demo</p></main>;
}
