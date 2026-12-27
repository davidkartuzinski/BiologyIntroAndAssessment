"use client";

import dynamic from "next/dynamic";
import type { OpenLesson } from "@/lib/lessons/working-store";

/** The editor runs only in a browser, and only this page downloads it. */
const LessonEditor = dynamic(() => import("@/components/lessons/editor/lesson-editor"), { ssr: false, loading: () => <p role="status">Opening the editor…</p> });

export const EditorLoader = ({ open }: { open: OpenLesson }) => <LessonEditor open={open} />;
