"use client";

import { useEffect, useRef, useState } from "react";
import { readContact } from "@/lib/contact";
import { cn } from "@/lib/utils";
import { site } from "@/site/site";

/** A button that turns into an email link. The keyboard and screen readers follow it to the link. */
export function ContactAddress({ className }: { className?: string }) {
  const [address, setAddress] = useState<string | null>(null);
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (address) link.current?.focus();
  }, [address]);
  const style = cn("inline-flex min-h-11 items-center underline underline-offset-4 hover:text-primary", className);
  return address
    ? <a ref={link} href={`mailto:${address}`} className={style}>{address}</a>
    : <button type="button" onClick={() => setAddress(readContact(site.contact))} className={cn(style, "cursor-pointer")}>Show our email address</button>;
}
