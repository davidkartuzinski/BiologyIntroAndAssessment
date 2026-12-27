import type { MetadataRoute } from "next";
import { site } from "@/site/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: site.name,
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/brand/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
