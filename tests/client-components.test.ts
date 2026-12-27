import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// A hook in a file without "use client" compiles and passes the type check,
// but the page fails as soon as the server renders it. This broke the live
// lesson page on 27 December 2026.
const src = join(import.meta.dirname, "..", "src");
const CALLS_A_HOOK = /\buse(?:[A-Z]\w*)?\(/;
const IS_CLIENT = /^\s*["']use client["']/;

function withoutComments(code: string) {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

test("every component file that calls a hook is a client file", () => {
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".tsx"));
  assert.ok(files.length > 50, "the component files were found");
  const wrong = files.filter((name) => {
    const code = withoutComments(readFileSync(join(src, name), "utf8"));
    return CALLS_A_HOOK.test(code) && !IS_CLIENT.test(code);
  });
  assert.deepEqual(wrong, [], 'add "use client" at the top of these files');
});
