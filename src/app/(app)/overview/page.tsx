import type { Metadata } from "next";
import { Overview } from "./view";

export const metadata: Metadata = { title: "Overview" };
export const instant = false;
export default function Page() { return <Overview />; }
