/** Pictures uploaded for lessons. Pure, shared by the editor, the lesson page and the server. */
import { site } from "../../site/site.ts";

/** Lesson files hold full https addresses, so an uploaded picture gets one too. */
export const SITE_URL: string = site.url;
export const LESSON_IMAGE_PATH = "/api/lesson-images/";
/** Vercel refuses request bodies over 4.5 MB, so the browser makes a picture smaller before sending it. */
export const MAX_LESSON_IMAGE_BYTES = 4 * 1024 * 1024;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isImageId = (id: string) => UUID.test(id);

export const uploadedImageUrl = (id: string) => `${SITE_URL}${LESSON_IMAGE_PATH}${id}`;

/** An uploaded picture is loaded from the address the reader is on, so their sign-in goes with the request. */
export function imageSrc(url: string): string {
  const prefix = `${SITE_URL}${LESSON_IMAGE_PATH}`;
  return url.startsWith(prefix) && isImageId(url.slice(prefix.length)) ? url.slice(SITE_URL.length) : url;
}
