"use client";

import dynamic from "next/dynamic";
import type { KnownWord } from "@/lib/lessons/words";
import type { OpenLesson } from "@/lib/lessons/working-store";

/** The editor runs only in a browser, and only this page downloads it. */
const LessonEditor = dynamic(() => import("@/components/lessons/editor/lesson-editor"), { ssr: false, loading: () => <p role="status">Opening the editor…</p> });

export const EditorLoader = (props: { open: OpenLesson; glossary: KnownWord[] }) => <LessonEditor {...props} />;
