"use client";

import { Maximize2, X } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { StoredImage } from "@/lib/placement/logic";

/** Image credit shown under the picture: "Original diagram" or title, author, source and licence. */
export function ImageCredit({ credit }: { credit: StoredImage["credit"] }) {
  if (!credit) return null;
  if ("original" in credit) return <figcaption className="text-xs text-muted-foreground">Original diagram</figcaption>;
  return (
    <figcaption className="text-xs text-muted-foreground">
      “{credit.title}”{credit.author ? ` by ${credit.author}` : ""} ·{" "}
      <a href={credit.source_url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
        source<span className="sr-only"> (opens in a new tab)</span>
      </a>{" "}
      · {credit.licence}
    </figcaption>
  );
}

/**
 * A question or option picture from the private bucket. The page shows a
 * small version; selecting it opens the original file (the full resolution
 * that was imported) in a viewer: fit to the screen, or actual size with
 * scrolling, or in a new tab. Alt text is required content.
 */
const noSubscribe = () => () => {};

export function PlacementImage({ image, url, small = false }: { image: StoredImage; url: string | undefined; small?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // False while rendering on the server and during hydration, true afterwards, so the portal never causes a mismatch.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [actualSize, setActualSize] = useState(false);

  if (!url) {
    return (
      <figure className="space-y-1.5">
        <p className="rounded-xl border border-dashed border-border bg-surface p-3 text-sm text-muted-foreground">Picture unavailable: {image.alt}</p>
        <ImageCredit credit={image.credit} />
      </figure>
    );
  }

  const open = (event: React.MouseEvent) => {
    // The picture may sit inside an answer option's label: opening it must not choose that option.
    event.preventDefault();
    event.stopPropagation();
    setActualSize(false);
    dialog.current?.showModal();
  };

  return (
    <figure className="space-y-1.5">
      <button
        type="button"
        onClick={open}
        className="group relative block min-h-11 w-fit cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label={`Enlarge picture: ${image.alt}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link from private storage */}
        <img src={url} alt={image.alt} className={small ? "max-h-24 w-auto rounded-lg border border-border bg-white" : "max-h-72 w-auto max-w-full rounded-xl border border-border bg-white"} />
        <span aria-hidden className="absolute right-2 bottom-2 flex items-center gap-1.5 rounded-lg border border-border bg-surface-elevated/95 px-2.5 py-1 text-xs font-semibold text-foreground shadow-xs group-hover:bg-surface-elevated">
          <Maximize2 className="size-3.5" />
          {small ? null : "Enlarge"}
        </span>
      </button>
      <ImageCredit credit={image.credit} />
      {!inBrowser
        ? null
        : createPortal(
            // Rendered at the end of the page so clicks inside it never reach an answer option.
            <dialog
              ref={dialog}
              aria-label={image.alt}
              onClick={(event) => {
                if (event.target === dialog.current) dialog.current?.close(); // click on the dark backdrop
              }}
              className="m-auto max-h-[95vh] w-[95vw] max-w-[95vw] rounded-2xl border border-border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/70"
            >
              <div className="flex max-h-[95vh] flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">{image.alt}</p>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <button
                      type="button"
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border bg-surface-elevated px-3.5 py-2 font-semibold text-foreground hover:bg-muted"
                      onClick={() => setActualSize((value) => !value)}
                      aria-pressed={actualSize}
                    >
                      {actualSize ? "Fit to screen" : "Actual size"}
                    </button>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface-elevated px-3.5 py-2 font-semibold text-primary underline-offset-4 hover:bg-muted hover:underline"
                    >
                      Open in new tab<span className="sr-only"> (full resolution)</span>
                    </a>
                    <button
                      type="button"
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-secondary px-3.5 py-2 font-semibold text-secondary-foreground hover:bg-accent"
                      onClick={() => dialog.current?.close()}
                      autoFocus
                    >
                      <X className="size-4" aria-hidden /> Close
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-auto p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element -- original file, shown at full resolution */}
                  <img
                    src={url}
                    alt={image.alt}
                    className={actualSize ? "max-w-none bg-white" : "mx-auto max-h-[75vh] w-auto max-w-full rounded-lg bg-white object-contain"}
                  />
                </div>
                <div className="border-t border-border px-4 py-3">
                  <ImageCredit credit={image.credit} />
                </div>
              </div>
            </dialog>,
            document.body,
          )}
    </figure>
  );
}
