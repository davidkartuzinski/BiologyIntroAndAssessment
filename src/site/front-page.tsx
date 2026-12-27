import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { cn } from "@/lib/utils";
import { SubjectFigure } from "@/site/figures";
import { network, patterns, promotedLessons, site, subjects, type SubjectId } from "@/site/site";

/*
 * The public front page. Visitors read this and nothing else, so it holds
 * titles, questions and one sample exercise written for this page. Never
 * import lesson content here.
 */

const INK: Record<SubjectId, string> = { biology: "text-biology", mathematics: "text-mathematics", chemistry: "text-chemistry" };
const RULE: Record<SubjectId, string> = { biology: "border-biology", mathematics: "border-mathematics", chemistry: "border-chemistry" };

const WIDTH = "mx-auto w-full max-w-[80rem] px-6 lg:px-18";
const SECTION = `${WIDTH} py-14 lg:py-20`;
const H2 = "font-heading text-3xl font-medium tracking-tight lg:text-5xl";

function ButterflyNote({ subject, name, children, className }: { subject: SubjectId; name: string; children: string; className: string }) {
  return (
    <p className={cn("text-xs", className)}>
      <b className={INK[subject]}>{name}</b>
      <br />
      <span className="font-serif text-sm">{children}</span>
    </p>
  );
}

export function FrontPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col text-xs">
      <header className={cn(WIDTH, "flex items-center justify-between gap-4 py-4 lg:py-6")}>
        <BrandLogo />
        <nav aria-label="Main" className="flex items-center gap-7">
          {[["#subjects", "Subjects"], ["#teaching-patterns", "Teaching Patterns"], ["#short-lessons", "Short lessons"], ["#lauren", "About"]].map(([href, label]) => (
            <a key={href} href={href} className="hidden min-h-11 items-center font-medium hover:text-primary lg:inline-flex">{label}</a>
          ))}
          <ThemeToggle />
        </nav>
      </header>

      <main>
        <section className={cn(WIDTH, "relative pt-6 pb-12 lg:h-[43rem] lg:pt-16")}>
          <div className="lg:w-[33rem]">
            <h1 className="font-heading text-[3.25rem] leading-[1.02] font-medium tracking-[-0.035em] lg:text-[5.125rem]">Learn it until it makes sense.</h1>
            <p className="mt-5 max-w-[30rem] font-serif text-base">
              Lessons for understanding, not simply for passing tests. Biology comes first. Mathematics and Chemistry are planned.
            </p>
            {FRONT_PAGE_ONLY ? <p className="mt-7 max-w-[30rem] text-muted-foreground">This is a preview of the front page. Sign-in is not set up here.</p> : (
            <Suspense fallback={<div className="mt-7 h-11" />}>
              <Show when="signed-out">
                <div className="mt-7 flex flex-wrap gap-3">
                  <SignUpButton>
                    <Button>Create an account</Button>
                  </SignUpButton>
                  <SignInButton>
                    <Button variant="outline">Sign in</Button>
                  </SignInButton>
                </div>
              </Show>
            </Suspense>
            )}
            <p className="mt-3 text-muted-foreground">An administrator approves each account before it opens.</p>
          </div>

          {/* The site's butterfly, read by three subjects. */}
          <div className="lg:absolute lg:top-0 lg:right-0 lg:h-full lg:w-[40rem]">
            {/* eslint-disable-next-line @next/next/no-img-element -- small, already sized local file */}
            <img src="/brand/butterfly.webp" alt={`The ${site.name} butterfly, seen from the side`} width={707} height={596} className="mx-auto mt-9 mb-6 w-[19.5rem] dark:invert lg:absolute lg:top-[7.5rem] lg:left-0 lg:m-0 lg:w-[29.5rem]" />
            <svg aria-hidden width="640" height="690" className="absolute inset-0 hidden lg:block" fill="none" strokeWidth="2" stroke="currentColor">
              <path className={INK.biology} d="M14 116V262" />
              <path className={INK.mathematics} d="M370 104V146" />
              <path className={INK.chemistry} d="M370 440V556" />
            </svg>
            <div className="grid gap-5 lg:block">
              <ButterflyNote subject="biology" name="Biology" className="lg:absolute lg:top-6 lg:left-5 lg:w-60">It smells with its antennae. What else can they sense?</ButterflyNote>
              <ButterflyNote subject="mathematics" name="Mathematics" className="lg:absolute lg:-top-2 lg:left-[22.5rem] lg:w-60">Open the wings and both sides match. What makes that symmetry?</ButterflyNote>
              <ButterflyNote subject="chemistry" name="Chemistry" className="lg:absolute lg:top-[35.25rem] lg:left-[22.5rem] lg:w-60">Its black scales hold a pigment, melanin. What is a pigment?</ButterflyNote>
            </div>
          </div>
        </section>

        <section id="subjects" className="scroll-mt-4 border-t border-border">
          <div className={SECTION}>
            <h2 className={H2}>Start with a good question</h2>
            <ul className="mt-9 grid gap-11 lg:grid-cols-3 lg:gap-12">
              {subjects.map((subject) => (
                <li key={subject.id} className={cn("border-t-4 pt-4", RULE[subject.id])}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className={cn("font-sans text-base font-semibold", INK[subject.id])}>{subject.name}</h3>
                    <span className="text-muted-foreground">{subject.status === "open" ? "First to open" : "Planned"}</span>
                  </div>
                  <SubjectFigure subject={subject.id} className={cn("my-5 block w-full", INK[subject.id])} />
                  <p className="font-serif text-xl font-medium">{subject.question}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{subject.summary}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="teaching-patterns" className="scroll-mt-4 bg-surface-subtle">
          <div className={cn(SECTION, "grid items-center gap-9 lg:grid-cols-2 lg:gap-18")}>
            <div>
              <h2 className={H2}>Do something with every idea</h2>
              <p className="mt-4 mb-4 text-sm">
                Lessons use Teaching Patterns from <a href="https://www.ellee.org" className="font-medium text-primary underline underline-offset-4">Ellee.org</a>. Each one is a way to work with an idea, instead of only reading about it.
              </p>
              <ul className="border-t border-border">
                {patterns.map((pattern) => (
                  <li key={pattern.name} className="border-b border-border py-3.5">
                    <b className="font-serif text-lg font-medium">{pattern.name}</b>
                    <br />
                    <span className="text-sm text-muted-foreground">{pattern.summary}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t-2 border-foreground bg-background px-5 py-6 lg:px-8 lg:py-7">
              <p className="text-muted-foreground">Try one: <b className="text-foreground">What is false</b></p>
              <p className="mt-1 mb-4 font-serif text-2xl font-medium">“If it moves, it must be alive.”</p>
              <b>A student writes</b>
              <p className="mb-5 bg-[repeating-linear-gradient(transparent_0_35px,var(--border)_35px_36px)] font-serif text-base leading-9 text-primary">
                A river moves all day, but it isn’t alive. It has no cells, and it doesn’t reproduce.
              </p>
              <b className="text-feedback">A real person replies</b>
              <p className="mt-1.5 bg-feedback-surface px-4 py-3 font-serif text-base text-feedback italic">Good example. Now find something alive that hardly seems to move.</p>
            </div>
          </div>
        </section>

        <section id="short-lessons" className={cn(SECTION, "scroll-mt-4")}>
          <h2 className={H2}>Short lessons to read next</h2>
          <p className="mt-3.5 mb-7 max-w-[62ch] text-sm">Smaller lessons that stand on their own, built around a story or an essay worth knowing.</p>
          <ul className="grid gap-9 lg:grid-cols-2 lg:gap-18">
            {promotedLessons.map((lesson) => (
              <li key={lesson.title} className="border-t-2 border-foreground pt-4">
                <h3 className="font-heading text-2xl font-medium lg:text-3xl">{lesson.title}</h3>
                <p className="text-muted-foreground">{lesson.author}</p>
                <p className="mt-3.5 mb-3 font-serif text-base">{lesson.question}</p>
                <p className="font-semibold text-muted-foreground">{lesson.ready ? "Open to approved accounts" : "Coming soon"}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Dark in both themes, so it uses fixed theme values from the dark set. */}
        <section id="lauren" className="dark scroll-mt-4 bg-background text-foreground" data-theme="dark">
          <div className={cn(SECTION, "grid items-center gap-8 lg:grid-cols-[22.5rem_1fr] lg:gap-20")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- small, already sized local file */}
            <img src={site.logo.src} alt="" width={site.logo.width} height={site.logo.height} className="w-60 invert lg:w-[21rem]" />
            <div>
              <h2 className={H2}>Inspired by Lauren</h2>
              <p className="mt-4 max-w-[62ch] font-serif text-lg">
                This website carries Lauren’s name because Lauren inspired it. What began as a place for one student to study is becoming a place where anyone can learn these subjects with modern methods from Ellee.org. The purpose is to understand them, not simply to pass tests.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className={cn(WIDTH, "py-10 lg:py-14")}>
        <p className="mb-5 font-serif text-xl font-medium">Learn here. Teach with Ellee. Find paid work.</p>
        <ul className="grid gap-6 lg:grid-cols-3 lg:gap-12">
          {network.map((place) => (
            <li key={place.href}>
              <a href={place.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{place.name}</a>
              <p>{place.summary}</p>
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}
