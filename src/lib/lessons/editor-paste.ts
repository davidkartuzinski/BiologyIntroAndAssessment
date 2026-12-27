/** Tidies text copied from Google Docs, Word, a web page or another AI before it goes into the lesson editor. */

/**
 * Which heading levels become section titles. A document with one title at the
 * top and several chapters has its sections one level down.
 */
export function sectionLevel(levels: number[]): number {
  const sorted = [...new Set(levels)].sort((a, b) => a - b);
  return sorted.find((level) => levels.filter((other) => other === level).length > 1) ?? sorted[0] ?? 1;
}

/** The same for Markdown, which AI tools write. */
export function tidyMarkdown(text: string): string {
  const heading = /^(#{1,6})(?=\s)/gm;
  const split = sectionLevel([...text.matchAll(heading)].map((match) => match[1].length));
  return text.replace(heading, (marks) => (marks.length <= split ? "#" : "##"));
}

const SMALL = { sub: { from: "0123456789+-=()", to: "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎" }, sup: { from: "0123456789+-=()", to: "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾" } };

/** CO2 with a lowered 2 becomes CO₂. Anything without such a character stays as it is. */
export function smallText(text: string, kind: "sub" | "sup"): string {
  const { from, to } = SMALL[kind];
  const letters = [...text];
  return letters.every((letter) => from.includes(letter)) ? letters.map((letter) => [...to][from.indexOf(letter)]).join("") : text;
}

/** Browser only. "leftOut" names what a lesson's text cannot hold, so the writer is told. */
export function tidyHtml(html: string): { html: string; leftOut: string[] } {
  const page = new DOMParser().parseFromString(html, "text/html");
  const headings = [...page.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  const levelOf = (element: Element) => Number(element.tagName[1]);
  const split = sectionLevel(headings.map(levelOf));
  // The document's own title, with nothing under it before the first section. The lesson already has a title.
  const [first] = headings;
  const documentTitle = first && levelOf(first) < split && /^H[1-6]$/.test(first.nextElementSibling?.tagName ?? "") ? headings.shift() : undefined;
  documentTitle?.remove();
  for (const heading of headings) {
    const next = page.createElement(levelOf(heading) <= split ? "h1" : "h2");
    next.append(...heading.childNodes);
    heading.replaceWith(next);
  }
  for (const kind of ["sub", "sup"] as const) for (const element of page.querySelectorAll(kind)) element.replaceWith(smallText(element.textContent ?? "", kind));

  const count = (number: number, one: string, many: string) => (number === 0 ? [] : [number === 1 ? one : `${number} ${many}`]);
  const links = [...page.querySelectorAll("a[href]")].filter((link) => link.textContent?.trim());
  const pictures = page.querySelectorAll("img");
  const styled = page.querySelector('strong, em, i, u, b:not([style*="font-weight:normal"]), [style*="font-weight:700"], [style*="font-weight:bold"], [style*="font-style:italic"]');
  const leftOut = [...(documentTitle ? [`the document’s own title (“${documentTitle.textContent?.trim()}”)`] : []), ...count(pictures.length, "one picture", "pictures"), ...count(links.length, "one link", "links"), ...(styled ? ["bold and italics"] : [])];
  for (const link of page.querySelectorAll("a")) link.replaceWith(...link.childNodes);
  for (const picture of pictures) picture.remove();
  return { html: page.body.innerHTML, leftOut };
}
