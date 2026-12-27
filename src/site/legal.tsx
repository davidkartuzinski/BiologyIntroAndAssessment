import Link from "next/link";
import type { ReactNode } from "react";
import { ContactAddress } from "@/components/contact-address";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { site } from "@/site/site";

/*
 * This site's privacy page and terms. They describe what the system really
 * does. When a page starts storing something new, a new service is added or
 * AI is switched on, change these words in the same pull request. If people
 * must agree again, also raise policyVersion in site.ts.
 */

const UPDATED = "27 December 2026";
const LINK = "font-medium text-primary underline underline-offset-4";

/** One link for the end of public pages, sign-up and settings. */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={className}>
      <ul className="flex flex-wrap gap-x-6">
        <li><Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-primary">Privacy</Link></li>
        <li><Link href="/terms" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-primary">Terms and conditions</Link></li>
      </ul>
    </nav>
  );
}

function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pb-16">
      <header className="flex items-center justify-between gap-4 py-4 lg:py-6">
        <Link href="/" className="inline-flex min-h-11 items-center"><BrandLogo /></Link>
        <ThemeToggle />
      </header>
      <main className="pt-8 lg:pt-14">
        <h1 className="font-heading text-4xl font-medium tracking-tight lg:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Version {site.policyVersion}, last updated {UPDATED}</p>
        <p className="mt-6 max-w-[62ch] font-serif text-xl">{intro}</p>
        <div className="mt-10 max-w-[66ch] space-y-9 leading-relaxed">{children}</div>
      </main>
      <footer className="mt-14 border-t border-border pt-4 text-sm text-muted-foreground"><div className="flex flex-wrap gap-x-6"><LegalLinks /><ContactAddress /></div></footer>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-heading text-2xl font-medium">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-6">{children}</ul>;
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy" intro="We do not sell your information. We do not share it with advertisers, or with anyone else for their own use.">
      <Part title="What we keep">
        <List>
          <li><b>Your account:</b> your email address, your name if you give it, and whether your account is approved. If you sign in with Google, Google confirms your email address and may give us your name and picture.</li>
          <li><b>Your work:</b> your answers, drafts and test answers, how much help you say you had, and any photos you upload.</li>
          <li><b>Feedback and messages:</b> the reviews you receive, the messages about your work, and when they were read.</li>
          <li><b>Your Live Coaches:</b> if you ask someone to be your coach, the names and the email address you type, when we emailed them, and what they reply.</li>
          <li><b>Your choices:</b> who may review your work, with the date of each change.</li>
          <li><b>Email notifications:</b> which kinds you want, and when we last emailed you. We don’t keep a copy of the email.</li>
          <li><b>Who agreed:</b> whether you are 18 or older, or the name and email address of the parent or guardian who agreed for you, with the date and the version of this page.</li>
          <li><b>Technical records:</b> the services that run the site record things like your internet address and browser, to keep the site working and safe.</li>
        </List>
        <p>Please don’t put private details, such as your home address, in an answer, a photo or a message.</p>
      </Part>
      <Part title="Why we keep it">
        <p>We use it to open your account, save your work, let a real person review it, and keep the site safe. We don’t use it for advertising, and we don’t follow you to other websites.</p>
      </Part>
      <Part title="Who can see it">
        <List>
          <li><b>You</b> can see your own work, feedback and messages.</li>
          <li><b>Your reviewer</b> can see the work you submit, your photos and your messages, but only after you allow it in Settings. You can switch this off at any time.</li>
          <li><b>A Live Coach</b> you choose gets the first name you type, the lesson and how to help. They don’t see your answers, your account or your email address. Your reviewer can read what the coach replies, if you allowed them to review your work.</li>
          <li><b>An administrator</b> can see your name, email address and role, your coaches’ addresses, and who agreed for you, to approve accounts. The people who run the site can also reach stored information when they need to repair it or keep it safe.</li>
        </List>
        <p>Other students cannot see your work. We would give information to an authority only if the law required it.</p>
      </Part>
      <Part title="The services that run this site">
        <p>These companies handle information for us so that the site can work:</p>
        <List>
          <li><b>Clerk</b> runs sign-up and sign-in. It keeps your account details, and may keep them in the United States or another country.</li>
          <li><b>Supabase</b> stores your work, photos, feedback, messages, Live Coach requests and the record of who agreed, in Singapore.</li>
          <li><b>Resend</b> sends our emails: to Live Coaches, to parents who approve them, and to you when something is waiting on the site. It handles the email address and the email itself, with the names in it, and may keep them in the United States or another country.</li>
          <li><b>Vercel</b> runs the website and passes your requests to it.</li>
        </List>
        <p>Lesson videos come from YouTube. Nothing loads from YouTube until you choose to load a video. After that, Google’s own privacy policy applies to the video.</p>
        <p>Your work is not sent to any AI service. If that ever changes, we will update this page and ask you first.</p>
      </Part>
      <Part title="Cookies and your device">
        <p>We use only the cookies needed to keep you signed in, keep the site safe and remember a list you were looking at. Your choice of light or dark mode and text size is saved on your own device. There are no advertising cookies.</p>
      </Part>
      <Part title="Emails about your account">
        <p>We can email you when a message, a graded answer or a new lesson is waiting, or when there is work for you as a reviewer or administrator. We tell you on the site before the first one.</p>
        <p>These emails say only that something is waiting. They never contain your answers, messages or grades. If your account uses a parent’s address, they go to your parent. You can switch each kind on or off in Settings, and every email has a link that stops them all.</p>
      </Part>
      <Part title="If you are under 18">
        <p>A parent or guardian must create the account with you and agree to this page. They can use their own email address. We ask for their name and email address, and an administrator writes to them to check before the account opens.</p>
        <p>We don’t ask for the child’s name, age or date of birth. Please give a first name only, or none.</p>
        <p>Before we email a Live Coach for someone under 18, we ask the parent or guardian to approve that person. They can take the approval back at any time.</p>
        <p>A parent or guardian can ask to see, correct or delete the information at any time. They can also withdraw their agreement in Settings. The account then closes straight away, and they can ask us there to delete everything in it.</p>
      </Part>
      <Part title="If a student chose you as their Live Coach">
        <p>A student gave us your name and email address so that we could send you one email about a lesson. We use them for nothing else unless you say so. You don’t need an account.</p>
        <List>
          <li>We write again only if you tick a box that says we may, or if a different student asks for your help.</li>
          <li>Your reply and notes go to the student, and to their reviewer if the student allows it.</li>
          <li>“Don’t email me again” is in every email and always works. We then remove your address, and keep only a scrambled fingerprint of it so that nobody can ask us to email you again.</li>
          <li>You can ask us to show you, correct or delete what we have about you.</li>
        </List>
      </Part>
      <Part title="How long we keep it">
        <p>We keep your account and your work until you ask us to delete them. Copies in backups can last a little longer. Submitted answers and reviews can’t be changed on the site, so that you and your reviewer can look back at your progress.</p>
      </Part>
      <Part title="Your choices">
        <p>You can ask to see your information, correct it, get a copy of it or have it deleted. You can also change your mind about who reviews your work, in Settings. To ask, write to us. Deleting your sign-in from the profile menu does not delete your work, so please ask us to do that too.</p>
        <p><ContactAddress className={LINK} /></p>
      </Part>
      <Part title="Changes to this page">
        <p>When something here changes, we change the date at the top. If a change matters to how your information is used, we will tell you before it starts.</p>
      </Part>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms and conditions" intro={`These are the rules for using ${site.copyright}. By creating an account, you agree to them.`}>
      <Part title="Your account">
        <List>
          <li>An administrator approves each account before it opens, and may decline one.</li>
          <li>If you are under 18, a parent or guardian must create the account with you and agree to these terms and to our <Link href="/privacy" className={LINK}>privacy page</Link>.</li>
          <li>Use your own email address, or your parent’s if you are under 18. Keep your password to yourself, and don’t let anyone else use your account.</li>
        </List>
      </Part>
      <Part title="Using the site well">
        <List>
          <li>Submit your own work, and say honestly when you had help.</li>
          <li>Be kind in messages. Don’t send anything hurtful, unsafe or against the law.</li>
          <li>Ask someone before you give us their email address as your Live Coach.</li>
          <li>Upload only photos of your work. Don’t upload pictures of other people.</li>
          <li>Don’t try to open other people’s work, copy lessons in bulk or interfere with how the site runs.</li>
        </List>
      </Part>
      <Part title="Your work belongs to you">
        <p>You own what you write and upload. You allow us to store it and show it to you and to the people who review it, so that the site can do its job.</p>
      </Part>
      <Part title="Our lessons">
        <p>The lessons, design and other material on this site belong to {site.copyright} or to the people who made them. You may use them for your own study. Please ask before you copy, publish or sell them. Some material comes from other sources under its own licence, and that licence applies to it.</p>
      </Part>
      <Part title="What to expect">
        <p>We work to make lessons and feedback correct and useful, but mistakes can happen, and we can’t promise a particular exam result. The site may sometimes be closed for repairs, and lessons may change.</p>
        <p>This is an independent study site. It is not run or endorsed by Cambridge or by any exam board.</p>
      </Part>
      <Part title="Practical activities">
        <p>Follow the safety notes in each activity. If you are under 18, have a responsible adult with you. Don’t start an activity if you are not sure that it is safe.</p>
      </Part>
      <Part title="Other websites">
        <p>We link to other websites, and we don’t control them. Their own terms and privacy pages apply there.</p>
      </Part>
      <Part title="Closing an account">
        <p>You can stop using the site at any time and ask us to delete your account. A parent or guardian can close a child’s account in Settings. We may close an account that breaks these rules or puts someone at risk.</p>
      </Part>
      <Part title="Changes to these terms">
        <p>When these terms change, we change the date at the top. If a change is important, we will tell you before it starts. These terms never take away rights that the law gives you.</p>
      </Part>
    </LegalPage>
  );
}
