import { ExternalLink } from "lucide-react";
import type { Resource } from "@/content/schema.ts";
import { Badge } from "@/components/ui/badge";
import { YouTubeEmbed } from "@/components/content/youtube-embed";

const statusLabel: Record<Resource["status"], string> = {
  required: "Primary resource",
  optional: "Optional",
  "source-only": "Source only",
};

export function ResourceCard({
  resource,
  instructions = [],
  reviewNote,
  showDetails = false,
}: {
  resource: Resource;
  instructions?: string[];
  reviewNote?: string;
  showDetails?: boolean;
}) {
  return (
    <article className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs" id={`resource-${resource.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="info">{resource.type === "video" ? "Video" : "Reading"}</Badge>
        <Badge variant="outline">{statusLabel[resource.status]}</Badge>
      </div>
      <h4 className="font-heading text-xl font-semibold text-foreground">
        {resource.creator}, “{resource.title}”{resource.platform === "youtube" ? ", YouTube" : ""}
      </h4>
      {resource.platform === "youtube" ? <YouTubeEmbed url={resource.url} title={`${resource.creator}: ${resource.title}`} /> : null}
      {instructions.length > 0 ? (
        <div className="space-y-2">
          <p className="font-semibold text-foreground">{resource.type === "video" ? "What to look for" : "How to use it"}</p>
          <ul className="list-disc space-y-1.5 pl-6">
            {instructions.map((instruction) => (
              <li key={instruction}>{instruction}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {showDetails ? (
        <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="font-semibold text-foreground">When to use it</dt>
          <dd className="text-muted-foreground">{resource.whenToUse}</dd>
          <dt className="font-semibold text-foreground">Limits</dt>
          <dd className="text-muted-foreground">{resource.limits}</dd>
          {resource.accessLimitations ? (
            <>
              <dt className="font-semibold text-foreground">Note</dt>
              <dd className="text-muted-foreground">{resource.accessLimitations}</dd>
            </>
          ) : null}
          <dt className="font-semibold text-foreground">Last checked</dt>
          <dd className="text-muted-foreground">{resource.dateChecked ?? "No check date recorded"}</dd>
        </dl>
      ) : null}
      <div>
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary"
        >
          <span>Open on {resource.platform === "youtube" ? "YouTube" : "the Khan Academy website"}</span>
          <ExternalLink className="size-4 shrink-0" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
      {reviewNote ? <p className="text-sm text-muted-foreground">{reviewNote}</p> : null}
      <p className="text-sm text-muted-foreground">
        If this link stops working, continue with the lesson. No assessment answer depends on it.
      </p>
    </article>
  );
}
