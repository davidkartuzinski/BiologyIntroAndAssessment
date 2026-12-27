import { shadcn } from "@clerk/ui/themes";
import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Geist_Mono, Instrument_Sans, Literata } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { site } from "@/site/site";
import "./globals.css";

const ui = Instrument_Sans({ variable: "--font-ui", subsets: ["latin"] });

const reading = Literata({
  variable: "--font-reading",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
};

/** Synchronous pre-paint script: restores saved theme (light by default, never follows OS setting). */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("laurenstudies-theme");var d=t==="dark";document.documentElement.classList.toggle("dark",d);document.documentElement.dataset.theme=d?"dark":"light";document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${ui.variable} ${reading.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ClerkProvider
          appearance={{ theme: shadcn }}
          // Back to "/" after sign-in or sign-up: src/proxy.ts then sends each person to their dashboard by role.
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
        >
          <TooltipProvider>{children}</TooltipProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
