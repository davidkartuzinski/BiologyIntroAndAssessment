import type { PracticalActivity } from "@/content/schema.ts";
import { Alert } from "@/components/ui/alert";

export function PracticalCard({ practical }: { practical: PracticalActivity }) {
  return (
    <article className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-2xs" id={`practical-${practical.id}`}>
      <p className="max-w-[66ch]">
        <span className="font-semibold text-foreground">Purpose: </span>
        {practical.learningPurpose}
      </p>
      <div className="space-y-2">
        <p className="font-semibold text-foreground">Materials:</p>
        <ul className="list-disc space-y-1.5 pl-6">
          {practical.materials.map((material) => (
            <li key={material.item}>
              {material.optional ? `Optional ${material.item.toLowerCase()}` : material.item}
              {material.quantity ? ` (${material.quantity})` : ""}.
            </li>
          ))}
        </ul>
      </div>
      <Alert tone="warning" title="Safety">
        <ul className="list-disc space-y-1.5 pl-6">
          {practical.safety.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Alert>
      <div className="space-y-2">
        <p className="font-semibold text-foreground">Steps</p>
        <ol className="list-decimal space-y-1.5 pl-6">
          {practical.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
    </article>
  );
}
