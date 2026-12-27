"use client";

import { ChevronRight, ClipboardCheck, Download, Ear, FileText, FlaskConical, House, Leaf, MessageSquare, Settings, Shapes, Sigma, UserRoundPlus, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import {
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { activeHref, ancestorGroups, buildNav, type BadgeKey, type NavNode, type NavRole } from "@/components/nav/nav-config";
import { NewMessagesDot, NewMessagesText } from "@/components/replies/new-messages-dot";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof House> = {
  home: House,
  biology: Leaf,
  mathematics: Sigma,
  chemistry: FlaskConical,
  "review-queue": ClipboardCheck,
  "coach-messages": MessageSquare,
  "learner-messages": MessageSquare,
  "live-coaches": Ear,
  "sign-ups": UserRoundPlus,
  people: Users,
  "lesson-drafts": FileText,
  "teaching-patterns": Shapes,
  export: Download,
  settings: Settings,
};

export type NavCounts = Partial<Record<BadgeKey, number>>;

const badgeText: Record<BadgeKey, (n: number) => string> = {
  "unread-feedback": (n) => `${n} new review${n === 1 ? "" : "s"} to read`,
  "pending-review": (n) => `${n} question${n === 1 ? "" : "s"} awaiting review`,
  "unread-messages": (n) => `${n} new message${n === 1 ? "" : "s"}`,
  "new-placement-results": (n) => `New results: ${n}`,
  "new-sign-ups": (n) => `${n} sign-up${n === 1 ? "" : "s"} waiting for approval`,
  "subject-requests": (n) => `${n} student${n === 1 ? "" : "s"} asked for another subject`,
  "new-placement-answers": (n) => `${n} new placement answer${n === 1 ? "" : "s"}`,
};

function Icon({ id }: { id: string }) {
  const Glyph = ICONS[id];
  return Glyph ? <Glyph aria-hidden /> : null;
}

function Count({ badge, counts }: { badge?: BadgeKey; counts: NavCounts }) {
  const n = badge ? (counts[badge] ?? 0) : 0;
  if (!badge || n <= 0) return null;
  // Unread messages use the red dot before the label, with this text for screen readers.
  if (badge === "unread-messages") return <NewMessagesText count={n} />;
  // New placement results: the red dot before the label, with this text for screen readers.
  if (badge === "new-placement-results") return <span className="sr-only">, {badgeText[badge](n)}</span>;
  return (
    <span className="ml-auto inline-flex min-w-6 items-center justify-center rounded-sm bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground">
      <span aria-hidden>{n}</span>
      <span className="sr-only">{badgeText[badge](n)}</span>
    </span>
  );
}

function Tree({ pathname, role, counts, hiddenIds = [] }: { pathname: string | null; role: NavRole; counts: NavCounts; hiddenIds?: string[] }) {
  const nav = buildNav(role, hiddenIds);
  const active = pathname ? activeHref(pathname, nav) : null;
  const revealed = new Set(ancestorGroups(active, nav));
  // Collapsed groups are remembered per page; moving to a page inside a
  // collapsed group reopens that group so the active item is visible.
  const [state, setState] = useState<{ path: string | null; closed: Set<string> }>({ path: pathname, closed: new Set() });
  if (state.path !== pathname) {
    const closed = new Set([...state.closed].filter((id) => !revealed.has(id)));
    setState({ path: pathname, closed });
  }
  const isOpen = (id: string) => !state.closed.has(id);
  const toggle = (id: string) =>
    setState((current) => {
      const closed = new Set(current.closed);
      if (closed.has(id)) closed.delete(id);
      else closed.add(id);
      return { ...current, closed };
    });

  const renderChildren = (nodes: NavNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      if (node.kind === "label") {
        return (
          <li key={node.id} className="px-2.5 pt-3 pb-1 text-xs text-muted-foreground">
            {node.label}
          </li>
        );
      }
      if (node.kind === "link") {
        return (
          <SidebarMenuSubItem key={node.id}>
            <SidebarMenuSubButton asChild isActive={active === node.href}>
              <Link href={node.href} aria-current={active === node.href ? "page" : undefined}>
                {node.badge === "unread-messages" ? <NewMessagesDot count={counts["unread-messages"]} /> : null}
                {node.badge === "new-placement-results" ? <NewMessagesDot count={counts["new-placement-results"]} /> : null}
                <span>{node.label}</span>
                <Count badge={node.badge} counts={counts} />
              </Link>
            </SidebarMenuSubButton>
          </SidebarMenuSubItem>
        );
      }
      const open = isOpen(node.id);
      const listId = `nav-${node.id}`;
      return (
        <SidebarMenuSubItem key={node.id}>
          <SidebarMenuSubButton asChild>
            <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => toggle(node.id)} className="w-full">
              <ChevronRight className={cn("transition-transform", open && "rotate-90")} aria-hidden />
              <span>{node.label}</span>
            </button>
          </SidebarMenuSubButton>
          {open ? (
            <SidebarMenuSub id={listId} className={cn(depth > 0 && "mr-0")}>
              {renderChildren(node.children, depth + 1)}
            </SidebarMenuSub>
          ) : null}
        </SidebarMenuSubItem>
      );
    });

  return (
    <SidebarMenu className="gap-1">
      {nav.map((node) => {
        if (node.kind === "link") {
          return (
            <SidebarMenuItem key={node.id}>
              <SidebarMenuButton asChild isActive={active === node.href} tooltip={node.label}>
                <Link href={node.href} aria-current={active === node.href ? "page" : undefined}>
                  <Icon id={node.id} />
                  {node.badge === "unread-messages" ? <NewMessagesDot count={counts["unread-messages"]} /> : null}
                  <span>{node.label}</span>
                  <Count badge={node.badge} counts={counts} />
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        }
        if (node.kind === "label") {
          return (
            <li key={node.id} className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              {node.label}
            </li>
          );
        }
        const open = isOpen(node.id);
        const listId = `nav-${node.id}`;
        return (
          <SidebarMenuItem key={node.id}>
            {node.href ? (
              <>
                {/* Heading with its own page: the link navigates, the chevron expands. */}
                <SidebarMenuButton asChild isActive={active === node.href} tooltip={node.label}>
                  <Link href={node.href} aria-current={active === node.href ? "page" : undefined}>
                    <Icon id={node.id} />
                    <span className="font-semibold">{node.label}</span>
                  </Link>
                </SidebarMenuButton>
                <SidebarMenuAction
                  aria-expanded={open}
                  aria-controls={listId}
                  aria-label={`${open ? "Collapse" : "Expand"} ${node.label}`}
                  onClick={() => toggle(node.id)}
                >
                  <ChevronRight className={cn("transition-transform", open && "rotate-90")} aria-hidden />
                </SidebarMenuAction>
              </>
            ) : (
              <SidebarMenuButton aria-expanded={open} aria-controls={listId} onClick={() => toggle(node.id)} tooltip={node.label}>
                <Icon id={node.id} />
                <span className="font-semibold">{node.label}</span>
                <ChevronRight className={cn("ml-auto transition-transform", open && "rotate-90")} aria-hidden />
              </SidebarMenuButton>
            )}
            {open ? <SidebarMenuSub id={listId}>{renderChildren(node.children, 0)}</SidebarMenuSub> : null}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

function ActiveTree(props: { role: NavRole; counts: NavCounts; hiddenIds?: string[] }) {
  return <Tree pathname={usePathname()} {...props} />;
}

/** Sidebar hierarchy. The path-aware version streams in behind Suspense. */
export function StudyNav({ role, counts, hiddenIds = [] }: { role: NavRole; counts: NavCounts; hiddenIds?: string[] }) {
  return (
    <Suspense fallback={<Tree pathname={null} role={role} counts={counts} hiddenIds={hiddenIds} />}>
      <ActiveTree role={role} counts={counts} hiddenIds={hiddenIds} />
    </Suspense>
  );
}
