import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

// Lets the app be installed on a phone's home screen (Android/Chrome) with the brand icon.
// Icon files live in public/icons/; favicon, icon.svg and apple-icon.png in app/ are
// picked up by Next.js file conventions.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.name,
    short_name: BRAND.name,
    description: BRAND.description,
    lang: "es",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F7F7F8", // --bg (light)
    theme_color: "#22612F", // --primary-hover, icon gradient start
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
