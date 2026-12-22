import type { Metadata } from "next";
import { Climate } from "./view";

export const metadata: Metadata = { title: "Climate insights" };
export const instant = false;
export default function Page() { return <Climate />; }
