import { Alert } from "@/components/ui/alert";
import { getServiceStatus } from "@/lib/env/services";

export function DemoBanner() {
  const status = getServiceStatus();
  if (!status.demoMode) return null;
  return (
    <Alert tone="warning" role="status" title="Demo mode">
      Saving is not connected yet, so nothing you do here is stored. Lessons, glossary and resources work normally.
    </Alert>
  );
}
