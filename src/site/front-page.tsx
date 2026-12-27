import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { ContactAddress } from "@/components/contact-address";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { cn } from "@/lib/utils";
import { SubjectFigure } from "@/site/figures";
import { LegalLinks } from "@/site/legal";
import { PatternExplorer } from "@/site/pattern-explorer";
import { network, promotedLessons, site, subjects, type SubjectId } from "@/site/site";

/*
 * The public front page. Visitors read this and nothing else, so it holds
 * titles, questions and short examples written for this page. Never
 * import lesson content here.
 */

const INK: Record<SubjectId, string> = { biology: "text-biology", mathematics: "text-mathematics", chemistry: "text-chemistry" };
const RULE: Record<SubjectId, string> = { biology: "border-biology", mathematics: "border-mathematics", chemistry: "border-chemistry" };

const WIDTH = "mx-auto w-full max-w-[80rem] px-6 lg:px-18";
const SECTION = `${WIDTH} py-14 lg:py-20`;
const H2 = "font-heading text-3xl font-medium tracking-tight lg:text-5xl";

const SECTIONS = [["#subjects", "Subjects"], ["#teaching-patterns", "Teaching Patterns"], ["#short-lessons", "Short lessons"], ["#lauren", "About"]];

function FooterLinks({ title, links }: { title: string; links: string[][] }) {
  return (
    <nav aria-label={title}>
      <h2 className="mb-1 font-sans text-sm font-semibold">{title}</h2>
      <ul>
        {links.map(([href, label]) => (
          <li key={href}><a href={href} className="inline-flex min-h-11 items-center text-muted-foreground hover:text-primary hover:underline hover:underline-offset-4 lg:min-h-9">{label}</a></li>
        ))}
      </ul>
    </nav>
  );
}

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
          {SECTIONS.map(([href, label]) => (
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
          <div className={SECTION}>
            <h2 className={H2}>Do something with every idea</h2>
            <p className="mt-4 mb-8 max-w-[62ch] text-sm">
              Lessons use Teaching Patterns from <a href="https://www.ellee.org" className="font-medium text-primary underline underline-offset-4">Ellee.org</a>. Each one is a way to work with an idea, instead of only reading about it. Choose one to see an example.
            </p>
            <PatternExplorer />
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
              <h2 className={H2}>This is Lauren’s study site</h2>
              <div className="mt-4 max-w-[62ch] space-y-4 font-serif text-lg">
                <p>Lauren decided to get busy and really learn new subjects. Now Lauren thinks you should too.</p>
                <p>What began as one student’s place to study is becoming a place where anyone can learn, with modern methods from Ellee.org. The goal is to understand, not simply to pass tests.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border text-sm">
        <div className={cn(WIDTH, "grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_2fr] lg:gap-12 lg:py-16")}>
          <div>
            <BrandLogo />
            <p className="mt-4 max-w-[28ch] text-muted-foreground">{site.description}</p>
          </div>
          <FooterLinks title="Explore" links={SECTIONS} />
          {FRONT_PAGE_ONLY ? null : <FooterLinks title="Account" links={[["/sign-up", "Create an account"], ["/sign-in", "Sign in"]]} />}
          <div className={FRONT_PAGE_ONLY ? "lg:col-span-2" : undefined}>
            <h2 className="mb-2 font-sans text-sm font-semibold">Connected sites</h2>
            <ul className="space-y-3">
              {network.map((place) => (
                <li key={place.href}>
                  <a href={place.href} className="inline-flex min-h-8 items-center font-medium text-primary underline underline-offset-4">{place.name}</a>
                  <p className="text-muted-foreground">{place.summary}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="border-t border-border">
          <div className={cn(WIDTH, "flex flex-wrap items-center justify-between gap-x-10 gap-y-1 py-4 text-xs text-muted-foreground")}>
            <p>Copyright {site.copyright}</p>
            <div className="flex flex-wrap gap-x-6"><LegalLinks /><ContactAddress /></div>
          </div>
        </div>
      </footer>
    </div>
  );
}
