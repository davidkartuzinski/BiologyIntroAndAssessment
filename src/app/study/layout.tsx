import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { StudySidebar } from "@/components/study-sidebar";
import { TextSizeControl } from "@/components/text-size-control";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationNotice } from "@/components/notifications/notice-data";
import { NavData } from "@/components/nav/nav-data";
import { StudyNav } from "@/components/nav/study-nav";
import { FRONT_PAGE_ONLY } from "@/lib/auth/preview";
import { UserButton } from "@clerk/nextjs";
import { Suspense } from "react";

export default function StudyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (FRONT_PAGE_ONLY) return null;
  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <StudySidebar nav={<Suspense fallback={<StudyNav role={null} counts={{}} />}><NavData /></Suspense>} />
      <SidebarInset className="min-h-0 overflow-hidden">
        <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-3 border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur-xs sm:px-6">
          <SidebarTrigger />
          <div className="ml-auto flex items-center gap-3">
            <TextSizeControl />
            <ThemeToggle />
            {/* Clerk's standard profile menu: avatar, Manage account (Clerk's account page) and Sign out. */}
            <Suspense fallback={<div className="size-9 rounded-full bg-muted" />}>
              <UserButton />
            </Suspense>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
          <Suspense fallback={null}><NotificationNotice /></Suspense>
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
