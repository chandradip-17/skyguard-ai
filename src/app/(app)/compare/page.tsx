import type { Metadata } from "next";
import { Compare } from "./view";

export const metadata: Metadata = { title: "Compare cities" };
export const instant = false;
export default function Page() { return <Compare />; }
