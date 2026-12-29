import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  serverExternalPackages: ["@mozilla/readability", "jsdom", "cheerio", "imapflow", "mailparser"],
};

export default nextConfig;
