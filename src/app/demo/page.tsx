import type { Metadata } from "next";
import { Start } from "./start";

export const metadata: Metadata = { title: "Guided demo" };
export default function Page() { return <Start />; }
