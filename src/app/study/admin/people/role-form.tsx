"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import type { NewRole } from "@/lib/auth/approval-rules";
import type { AccountRole } from "@/lib/auth/roles";
import { changeRoleAction } from "./actions";

const LABELS: Record<NewRole, string> = { student: "Student", reviewer: "Reviewer", administrator: "Administrator", none: "No access" };

export function RoleForm({ userId, name, role }: { userId: string; name: string; role: AccountRole }) {
  const [result, action, pending] = useActionState(changeRoleAction, null);
  const [chosen, setChosen] = useState<NewRole>(role);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex flex-wrap gap-2.5">
        <select
          name="role"
          aria-label={`Role for ${name}`}
          value={chosen}
          onChange={(event) => setChosen(event.target.value as NewRole)}
          className="min-h-11 rounded-md border border-input bg-surface-elevated px-3 text-sm text-foreground"
        >
          {(Object.keys(LABELS) as NewRole[]).map((value) => <option key={value} value={value}>{LABELS[value]}</option>)}
        </select>
        <Button type="submit" variant="outline" disabled={pending || chosen === role} aria-label={`Save the role for ${name}`}>Save</Button>
      </div>
      <p role="status" className="text-xs">{result ? <span className={result.ok ? "text-feedback" : "text-error"}>{result.message}</span> : null}</p>
    </form>
  );
}
