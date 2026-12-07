import type { NextConfig } from "next";

// Cache Components is off on purpose: nearly every page is per-user and live
// (Supabase session + realtime), so classic dynamic rendering is simpler.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
