import type { Metadata } from "next";
import { Community } from "./view";

export const metadata: Metadata = { title: "Community reports" };
export const instant = false;
export default function Page() { return <Community />; }
