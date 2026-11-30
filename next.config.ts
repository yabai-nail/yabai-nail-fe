import type { NextConfig } from "next";

// Only the API's own media route is optimised. Photo falls back to unoptimized for anything else.
const api = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1");

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: api.protocol === "https:" ? "https" : "http",
        hostname: api.hostname,
        port: api.port,
        pathname: `${api.pathname.replace(/\/$/, "")}/media/**`,
        search: "",
      },
    ],
  },
};

export default nextConfig;
