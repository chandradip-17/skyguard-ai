import type { Metadata } from "next";
import { SettingsView } from "./view";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;
export default function Page() { return <SettingsView />; }
