import type { MetadataRoute } from "next";

/** Makes FlicksPicks installable (Add to Home Screen), which iPhones need for phone notifications. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FlicksPicks",
    short_name: "FlicksPicks",
    description: "The fantasy movie league: draft this year's movies and score FlicksPoints.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icons/icon-192.png?v=6", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png?v=6", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png?v=6", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
