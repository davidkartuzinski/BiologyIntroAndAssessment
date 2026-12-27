"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toldAction } from "@/app/study/notification-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Tells a person about the emails before the first one is sent. Showing it is what starts them. */
export function Notice({ due, address, about }: { due: boolean; address: string; about: string[] }) {
  // Only the first answer counts: pages refresh by themselves, and the notice must not vanish while someone reads it.
  const [open, setOpen] = useState(due);
  useEffect(() => {
    if (open) void toldAction();
  }, [open]);
  if (!open) return null;
  return (
    <div className="px-5 pt-5 sm:px-8">
      <Alert title="We can now email you when something is waiting">
        <p>From now on, we write to {address} about: {about.join(", ").toLowerCase()}. An email never contains answers, messages or grades.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={() => setOpen(false)}>OK</Button>
          <Link href="/study/settings#email" onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Change or stop these emails</Link>
        </div>
      </Alert>
    </div>
  );
}
