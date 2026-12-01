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
      <a href={credit.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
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
      <figure className="space-y-1">
        <p className="rounded border border-dashed p-2 text-sm text-muted-foreground">Picture unavailable: {image.alt}</p>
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
    <figure className="space-y-1">
      <button
        type="button"
        onClick={open}
        className="group relative block w-fit cursor-zoom-in rounded focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label={`Enlarge picture: ${image.alt}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link from private storage */}
        <img src={url} alt={image.alt} className={small ? "max-h-24 w-auto rounded border" : "max-h-72 w-auto max-w-full rounded border"} />
        <span aria-hidden className="absolute right-1 bottom-1 flex items-center gap-1 rounded bg-background/90 px-1.5 py-0.5 text-xs font-medium text-foreground shadow group-hover:bg-background">
          <Maximize2 className="size-3" />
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
              className="m-auto max-h-[95vh] w-[95vw] max-w-[95vw] rounded-lg bg-background p-0 text-foreground backdrop:bg-black/70"
            >
              <div className="flex max-h-[95vh] flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                  <p className="text-sm font-medium">{image.alt}</p>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <button type="button" className="rounded border px-2 py-1" onClick={() => setActualSize((value) => !value)} aria-pressed={actualSize}>
                      {actualSize ? "Fit to screen" : "Actual size"}
                    </button>
                    <a href={url} target="_blank" rel="noopener noreferrer" className="rounded border px-2 py-1 underline-offset-2 hover:underline">
                      Open in new tab<span className="sr-only"> (full resolution)</span>
                    </a>
                    <button type="button" className="flex items-center gap-1 rounded border px-2 py-1" onClick={() => dialog.current?.close()} autoFocus>
                      <X className="size-4" aria-hidden /> Close
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-auto p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- original file, shown at full resolution */}
                  <img
                    src={url}
                    alt={image.alt}
                    className={actualSize ? "max-w-none" : "mx-auto max-h-[75vh] w-auto max-w-full object-contain"}
                  />
                </div>
                <div className="border-t px-3 py-2">
                  <ImageCredit credit={image.credit} />
                </div>
              </div>
            </dialog>,
            document.body,
          )}
    </figure>
  );
}
