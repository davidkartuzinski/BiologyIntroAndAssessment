import type { MeaningDetails as Details } from "@/lib/glossary/logic";
import { CreditedImage } from "@/components/teaching-patterns/frame";

export function Examples({ items = [] }: { items?: string[] }) {
  if (items.length === 0) return null;
  return <ul className="max-w-[66ch] space-y-1 font-serif italic">{items.map((item) => <li key={item}>“{item}”</li>)}</ul>;
}

export function WordOrigin({ text }: { text: string }) {
  return <p className="max-w-[66ch] text-muted-foreground"><span className="font-semibold">Where the word comes from: </span>{text}</p>;
}

/** What a meaning in the glossary has beside its definition. */
export function MeaningDetails({ examples, note, image }: Details) {
  return (
    <>
      <Examples items={examples} />
      {note ? <p className="max-w-[66ch] whitespace-pre-line text-muted-foreground">{note}</p> : null}
      {image ? <div className="max-w-xs"><CreditedImage image={image} /></div> : null}
    </>
  );
}
