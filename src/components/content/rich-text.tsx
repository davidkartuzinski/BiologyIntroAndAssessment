import { Fragment, type ReactNode } from "react";
import { parseRichText } from "@/lib/lessons/rich-text";

/** Lesson text with its bold, italics and links. "words" draws the plain parts, for example with dictionary tooltips. */
export function RichText({ text, words = (part) => part }: { text: string; words?: (part: string) => ReactNode }) {
  return parseRichText(text).map(({ text: part, bold, italic, href }, index) => {
    // A dictionary word is a button, which cannot sit inside a link.
    let shown: ReactNode = href ? part : words(part);
    if (italic) shown = <em>{shown}</em>;
    if (bold) shown = <strong className="font-semibold">{shown}</strong>;
    if (href) shown = <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">{shown}<span className="sr-only"> (opens in a new tab)</span></a>;
    return <Fragment key={index}>{shown}</Fragment>;
  });
}
