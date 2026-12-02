import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { BookOpen, CheckCircle2, MessageSquareHeart, PenLine } from "lucide-react";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    number: "01",
    title: "Study the material",
    description:
      "Read through lessons at an unhurried pace, check unfamiliar words as you go, and take time to understand each idea.",
    icon: BookOpen,
  },
  {
    number: "02",
    title: "Answer thoughtfully",
    description:
      "Write your own answers to each question, save drafts while you think, and revise your work whenever you want to improve it.",
    icon: PenLine,
  },
  {
    number: "03",
    title: "Receive real feedback",
    description:
      "A real person reads your answers carefully and replies with clear, personal feedback to help you build genuine understanding.",
    icon: MessageSquareHeart,
  },
  {
    number: "04",
    title: "See your progress",
    description:
      "Keep track of what you have answered, what has been reviewed, and which ideas deserve a second look.",
    icon: CheckCircle2,
  },
] as const;

/** Public home page for guests. Authenticated visitors are routed straight to their dashboard by src/proxy.ts. */
export default function HomePage() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex min-h-20 w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <BrandLogo />
          <div className="flex items-center gap-3">
            <ThemeToggle showLabel />
            <Suspense fallback={<div className="h-11 w-24 rounded-xl bg-muted" />}>
              <Show when="signed-out">
                <SignInButton>
                  <Button>Sign in</Button>
                </SignInButton>
              </Show>
            </Suspense>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border/70">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_color-mix(in_oklch,var(--primary)_11%,transparent),_transparent_68%)]"
          />
          <div className="relative mx-auto w-full max-w-4xl px-5 py-16 sm:px-8 sm:py-24">
            <div className="max-w-3xl space-y-7">
              <p className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary-soft px-4 py-1.5 text-xs font-semibold tracking-wide text-primary uppercase">
                Quiet, thoughtful study
              </p>
              <h1 className="font-heading text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                A calm space to study and learn for real.
              </h1>
              <p className="max-w-[58ch] text-lg leading-relaxed text-muted-foreground sm:text-xl">
                Lauren Studies is where Lauren and others come to study deeply,
                think through questions in their own words, and learn for real.
              </p>

              <div className="space-y-4 pt-2">
                <Suspense fallback={<div className="h-12 w-64 rounded-xl bg-muted" />}>
                  <div className="flex flex-wrap items-center gap-4">
                    <Show when="signed-out">
                      <SignInButton>
                        <Button size="lg">Sign in</Button>
                      </SignInButton>
                      <SignUpButton>
                        <Button size="lg" variant="outline">
                          Create account
                        </Button>
                      </SignUpButton>
                    </Show>
                  </div>
                </Suspense>
                <p className="text-sm text-muted-foreground">
                  New accounts are approved before access is opened.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          aria-labelledby="how-it-works-heading"
          className="mx-auto w-full max-w-5xl px-5 py-16 sm:px-8 sm:py-20"
        >
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
              How it works
            </p>
            <h2
              id="how-it-works-heading"
              className="font-heading text-3xl font-semibold tracking-tight text-foreground"
            >
              Unhurried study, step by step
            </h2>
            <p className="text-base text-muted-foreground">
              Everything here is arranged to support clear thinking and honest understanding.
            </p>
          </div>

          <ol className="mt-10 grid gap-6 sm:grid-cols-2">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.number}
                  className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-2xs sm:p-7"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                      {step.number}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-heading text-xl font-semibold text-foreground">
                      {step.title}
                    </h3>
                    <p className="text-base leading-relaxed text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Who it is for */}
        <section
          aria-labelledby="who-it-is-for-heading"
          className="border-t border-border/70 bg-surface"
        >
          <div className="mx-auto w-full max-w-4xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-[62ch] space-y-5">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                Who it is for
              </p>
              <h2
                id="who-it-is-for-heading"
                className="font-heading text-3xl font-semibold tracking-tight text-foreground"
              >
                Built for Lauren and invited learners
              </h2>
              <p className="text-base leading-relaxed text-foreground">
                Lauren Studies was created first as a quiet, steady study desk for
                Lauren, and welcomes others who are invited to learn here alongside her.
              </p>
              <p className="text-base leading-relaxed text-muted-foreground">
                It is meant for learners who want room to read carefully, write
                honestly, and hear back from a real person who takes the time to
                review their work.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
          <BrandLogo compact />
          <p className="text-sm text-muted-foreground">www.laurenstudies.com</p>
        </div>
      </footer>
    </div>
  );
}
