import type { Metadata } from "next";
import { Suspense } from "react";
import { Assistant } from "./view";

export const metadata: Metadata = { title: "SKY AI" };
export const instant = false;
export default function Page() { return <Suspense><Assistant /></Suspense>; }
