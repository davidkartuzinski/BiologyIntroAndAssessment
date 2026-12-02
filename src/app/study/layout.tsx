import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { StudySidebar } from "@/components/study-sidebar";
import { TextSizeControl } from "@/components/text-size-control";
import { NavData } from "@/components/nav/nav-data";
import { StudyNav } from "@/components/nav/study-nav";
import { UserButton } from "@clerk/nextjs";
import { Suspense } from "react";

export default function StudyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <StudySidebar nav={<Suspense fallback={<StudyNav role={null} counts={{}} />}><NavData /></Suspense>} />
      <SidebarInset className="min-h-0 overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4" />
          <p className="text-sm font-medium">Biology study</p>
          <div className="ml-auto flex items-center gap-3">
            <TextSizeControl />
            {/* Clerk's standard profile menu: avatar, Manage account (Clerk's account page) and Sign out. */}
            <Suspense fallback={<div className="size-7" />}>
              <UserButton />
            </Suspense>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
