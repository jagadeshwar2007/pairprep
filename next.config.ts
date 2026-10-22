import type { NextConfig } from "next";
import subjectAliases from "./data/subject-id-aliases.json";

const nextConfig: NextConfig = {
  /* config options here */
  // Old subject ids keep working: permanent (308) redirects to the permanent ids.
  async redirects() {
    return Object.entries(subjectAliases.aliases).map(([legacyId, uid]) => ({
      source: `/resources/:year/:branch/:semester/${legacyId}`,
      destination: `/resources/:year/:branch/:semester/${uid}`,
      permanent: true,
    }));
  },
  cacheComponents: true,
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
