"use client";

import { SignOutButton, UserButton } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar";

export function StudySidebar({ nav }: { nav: React.ReactNode }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-5">
        <BrandLogo compact hideWordmarkInCollapsedSidebar />
        <p className="truncate text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          Calm study desk
        </p>
      </SidebarHeader>
      <SidebarSeparator />
      <SidebarContent className="py-2">
        <SidebarGroup>
          <SidebarGroupContent>{nav}</SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="gap-2.5 p-3">
        <div className="flex min-h-11 items-center gap-3 px-2">
          <UserButton />
          <span className="truncate text-sm font-medium text-sidebar-foreground group-data-[collapsible=icon]:hidden">
            Your account
          </span>
        </div>
        <SignOutButton redirectUrl="/">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground hover:text-sidebar-foreground group-data-[collapsible=icon]:justify-center"
            aria-label="Log out"
          >
            <LogOut aria-hidden />
            <span className="group-data-[collapsible=icon]:sr-only">Log out</span>
          </Button>
        </SignOutButton>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
