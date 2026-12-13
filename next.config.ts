import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Share-card fonts are read from disk at request time.
  outputFileTracingIncludes: {
    "/wallet/**": ["./node_modules/@fontsource/overpass/files/overpass-latin-{400,900}-normal.woff"],
    "/api/actions/**": ["./node_modules/@fontsource/overpass/files/overpass-latin-{400,900}-normal.woff"],
  },
  partialPrefetching: true,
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
