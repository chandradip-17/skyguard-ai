"use client";
import { useEffect } from "react";
import { ErrorState } from "@/components/ui";

export default function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div className="max-w-2xl"><ErrorState message="Something in this page broke. Trying again usually fixes it. If it does not, reload the page." retry={retry} /></div>;
}
