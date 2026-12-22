import type { Metadata } from "next";
import { Forecast } from "./view";

export const metadata: Metadata = { title: "Forecast" };
export const instant = false;
export default function Page() { return <Forecast />; }
