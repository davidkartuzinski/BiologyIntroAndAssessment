/**
 * The site's contact address is kept scrambled in the code and in every page,
 * and is put together only when a person asks to see it.
 */
export function readContact(scrambled: string): string {
  return [...atob(scrambled)].reverse().join("");
}
