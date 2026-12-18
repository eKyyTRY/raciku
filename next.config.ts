import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const configuredSupabaseOrigin = (() => {
  try {
    const value = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    return value ? new URL(value).origin : "";
  } catch {
    return "";
  }
})();
const supabaseConnectSources = configuredSupabaseOrigin
  ? `${configuredSupabaseOrigin} ${configuredSupabaseOrigin.replace(/^https:/, "wss:")}`
  : "https://*.supabase.co wss://*.supabase.co";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://hcaptcha.com https://*.hcaptcha.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://hcaptcha.com https://*.hcaptcha.com",
  "img-src 'self' data: blob: https://hcaptcha.com https://*.hcaptcha.com",
  "font-src 'self' data:",
  "frame-src https://hcaptcha.com https://*.hcaptcha.com",
  `connect-src 'self' https://hcaptcha.com https://*.hcaptcha.com ${supabaseConnectSources}${isDev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    useTypeScriptCli: false,
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
        ],
      },
    ];
  },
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
