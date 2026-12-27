"use client";

/** Keeps a student's sentences (sentences.ts) in the student's own browser. */
import { useState, useSyncExternalStore } from "react";
import { addSentence, parseSentences, removeSentence, type Sentences } from "@/lib/lessons/sentences.ts";

const NOTHING = "";
/** What this page last read or wrote. Also what counts when the browser refuses to keep anything. */
const known = new Map<string, string>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

function readRaw(key: string): string {
  if (!known.has(key)) {
    try {
      known.set(key, window.localStorage.getItem(key) ?? NOTHING);
    } catch {
      known.set(key, NOTHING);
    }
  }
  return known.get(key)!;
}

function writeRaw(key: string, raw: string) {
  known.set(key, raw);
  try {
    if (raw === NOTHING) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
  } catch {
    // Private windows can refuse. The sentences then last as long as the page.
  }
  tell();
}

function subscribe(listener: () => void) {
  const elsewhere = (event: StorageEvent) => {
    if (event.key === null) known.clear();
    else known.delete(event.key);
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", elsewhere);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", elsewhere);
  };
}

/** Without a key nothing is kept, as on a teacher's preview. */
export function useSentences(key: string | undefined) {
  const [unkept, setUnkept] = useState(NOTHING);
  const kept = useSyncExternalStore(subscribe, () => (key ? readRaw(key) : NOTHING), () => NOTHING);
  const now = parseSentences(key ? kept : unkept);
  const save = (next: Sentences) => (key ? writeRaw(key, JSON.stringify(next)) : setUnkept(JSON.stringify(next)));
  return {
    ...now,
    add: (meaningId: string, text: string) => save(addSentence(now, meaningId, text)),
    remove: (meaningId: string, index: number) => save(removeSentence(now, meaningId, index)),
    /** Erases every sentence. */
    finish: () => save({ done: true, written: {} }),
    again: () => save({ written: {} }),
  };
}
