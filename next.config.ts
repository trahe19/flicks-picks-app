import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // TMDB already serves pre-sized posters (w342/w500); skipping Vercel's
    // optimizer keeps us well inside the free-tier image quota.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.tmdb.org",
        pathname: "/t/p/**",
      },
      {
        protocol: "https",
        hostname: "img.omdbapi.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com", // Google profile photos
      },
    ],
  },
  experimental: {
    // Pages you've been to come back instantly (like flipping between tabs in an app) instead of
    // re-loading each time; anything you change still refreshes them right away.
    staleTimes: { dynamic: 30, static: 300 },
    serverActions: {
      allowedOrigins: ["localhost:3000"],
    },
  },
};

export default nextConfig;
