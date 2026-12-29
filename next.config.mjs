// Plain JavaScript, not .ts: "next start" would need TypeScript, which production installs leave out.
/** @type {import("next").NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  serverExternalPackages: ["@mozilla/readability", "jsdom", "imapflow", "mailparser", "nodemailer"],
};

export default nextConfig;
