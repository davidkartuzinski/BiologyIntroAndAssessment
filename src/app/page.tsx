import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** Signed-out home page. Signed-in visitors never see it: src/proxy.ts sends them to their dashboard. */
export default function HomePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl space-y-8">
        <Badge variant="secondary">Private study space</Badge>
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight">
            Biology study
          </h1>
          <p className="text-lg leading-8 text-muted-foreground">
            A quiet place to ask questions, define words, and work through
            ideas with a patient tutor. Sign in to open the study desk.
          </p>
        </div>
        <Suspense fallback={<div className="h-9" />}>
          <div className="flex flex-wrap items-center gap-3">
            <Show when="signed-out">
              <SignInButton>
                <Button>Sign in</Button>
              </SignInButton>
              <SignUpButton>
                <Button variant="outline">Create account</Button>
              </SignUpButton>
            </Show>
          </div>
        </Suspense>
      </div>
    </main>
  );
}
