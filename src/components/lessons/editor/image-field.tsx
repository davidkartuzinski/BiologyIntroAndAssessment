"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { imageSrc, MAX_LESSON_IMAGE_BYTES, SITE_URL } from "@/lib/lessons/images";

const LONGEST_SIDE = 2000;

type Credit = { title?: string; author?: string; sourceUrl?: string; licence?: string };
export type ImageValue = { url?: string; alt?: string; credit?: Credit };

async function redraw(picture: ImageBitmap, longest: number, type: string): Promise<Blob | null> {
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.88));
}

/** Makes the picture a sensible size. Drawing it again also removes hidden details such as where a photo was taken. */
async function prepare(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!picture) throw new Error("This browser can’t open that file. Use a JPEG, PNG or WebP picture. For an iPhone HEIC photo, take a screenshot of it and use that.");
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  let result = await redraw(picture, LONGEST_SIDE, type);
  if (result && result.size > MAX_LESSON_IMAGE_BYTES) result = await redraw(picture, 1400, "image/jpeg");
  picture.close();
  if (!result) throw new Error("The picture could not be prepared. Please try another one.");
  return result;
}

async function upload(file: File): Promise<string> {
  const body = await prepare(file);
  const response = await fetch("/api/lesson-images", { method: "POST", body, headers: { "Content-Type": body.type } });
  const answer = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !answer.url) throw new Error(answer.error ?? "The picture could not be uploaded. Please try again.");
  return answer.url;
}

function Line({ label, help, value, onChange, type = "text" }: { label: string; help?: string; value: string | undefined; onChange: (value: string) => void; type?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold">{label}</label>
      {help ? <p id={`${id}-help`} className="text-muted-foreground">{help}</p> : null}
      <Input id={id} type={type} aria-describedby={help ? `${id}-help` : undefined} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

/** A picture: your own file or a link, what it shows, and whose it is. */
export function ImageField({ value, onChange }: { value: ImageValue; onChange: (value: ImageValue) => void }) {
  const id = useId();
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });
  const credit = value.credit ?? {};
  const own = credit.sourceUrl === SITE_URL;
  const setCredit = (change: Credit) => {
    const next = { ...credit, ...change };
    if (!next.author) delete next.author;
    onChange({ ...value, credit: next });
  };

  async function choose(file: File | undefined) {
    if (!file) return;
    setState({ busy: true, error: "" });
    try {
      const url = await upload(file);
      const fresh = !credit.sourceUrl && !credit.licence;
      onChange({ ...value, url, credit: fresh ? { ...credit, sourceUrl: SITE_URL, licence: "All rights reserved" } : credit });
      setState({ busy: false, error: "" });
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : "The picture could not be uploaded. Please try again." });
    }
  }

  return (
    <div className="space-y-5">
      {value.url && /^https:\/\//.test(value.url)
        // eslint-disable-next-line @next/next/no-img-element -- any https host, or our own protected address
        ? <img src={imageSrc(value.url)} alt="" referrerPolicy="no-referrer" className="max-h-64 max-w-full border border-border object-contain" />
        : null}
      <div className="space-y-1.5">
        <label htmlFor={`${id}-file`} className="block font-semibold">{value.url ? "Choose a different picture" : "Choose a picture from your computer or phone"}</label>
        <Input id={`${id}-file`} type="file" accept="image/*" disabled={state.busy} onChange={(event) => void choose(event.target.files?.[0])} />
        <p role="status" className="text-muted-foreground">{state.busy ? "Uploading…" : ""}</p>
        {state.error ? <Alert tone="error" role="alert">{state.error}</Alert> : null}
      </div>
      <Line label="Or paste the link to a picture" help="The address of the picture itself, starting with https." type="url" value={value.url?.startsWith(SITE_URL) ? "" : value.url} onChange={(url) => onChange({ ...value, url })} />
      <Line label="What does it show?" help="One sentence for someone who can’t see it." value={value.alt} onChange={(alt) => onChange({ ...value, alt })} />
      <fieldset className="space-y-1">
        <legend className="mb-1 font-semibold">Whose picture is it?</legend>
        {[{ mine: true, text: "Ours, made for this site" }, { mine: false, text: "Someone else’s" }].map(({ mine, text }) => (
          <label key={text} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="radio" name={`${id}-own`} className="size-5 shrink-0 accent-primary" checked={own === mine} onChange={() => setCredit(mine ? { sourceUrl: SITE_URL, licence: "All rights reserved" } : { sourceUrl: "", licence: "" })} />
            <span>{text}</span>
          </label>
        ))}
      </fieldset>
      <Line label="Title of the picture" value={credit.title} onChange={(title) => setCredit({ title })} />
      <Line label="Who made it (optional)" value={credit.author} onChange={(author) => setCredit({ author })} />
      {own ? null : <Line label="Page it comes from" help="Starting with https." type="url" value={credit.sourceUrl} onChange={(sourceUrl) => setCredit({ sourceUrl })} />}
      <Line label="Licence" help="How it may be used, such as CC BY 4.0, Public domain or All rights reserved." value={credit.licence} onChange={(licence) => setCredit({ licence })} />
    </div>
  );
}
