import type { Metadata } from "next";
import { Suspense } from "react";
import { Alerts } from "./view";

export const metadata: Metadata = { title: "Weather alerts" };
export const instant = false;
export default function Page() { return <Suspense><Alerts /></Suspense>; }
