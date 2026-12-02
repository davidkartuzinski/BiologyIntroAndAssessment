import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl items-center px-5 py-16">
      <div className="w-full space-y-5 rounded-2xl border border-border bg-card p-8 shadow-2xs">
        <h1 className="font-heading text-2xl font-semibold text-foreground">
          You do not have access to this page
        </h1>
        <p className="text-base text-muted-foreground">
          This page is for a different account role.
        </p>
        <Button asChild>
          <Link href="/study">Back to the dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
