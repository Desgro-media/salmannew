import type { NextConfig } from "next";
import path from "node:path";

const isDev = process.env.NODE_ENV === "development";

// What pages may load, and from where. The outside services here are Razorpay
// (checkout), Meta (pixel), Google (the map on Contact) and Vercel Blob (uploaded
// photos). Adding another one means listing it here, or the browser blocks it.
//
// script-src still allows inline scripts: Next.js puts its own on every page, and
// the alternative (a per-request nonce) would end page caching for the whole
// shop. So this stops scripts loading from anywhere else, data being sent
// anywhere else and the site being framed, but it is not a cure for injected
// inline script. That is what rendering everything as text is for.
//
// Razorpay's and Meta's scripts have no integrity hash on purpose: both are
// updated in place by their owners, and a pinned hash would break checkout.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://*.razorpay.com https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com https://*.razorpay.com https://www.facebook.com",
  "media-src 'self' blob: https://*.public.blob.vercel-storage.com",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws:" : ""} https://*.razorpay.com https://www.facebook.com https://connect.facebook.net`,
  // Deliberately open to any https address and to UPI app links: paying moves
  // through bank and wallet pages that cannot be listed in advance, and a missed
  // one is a lost sale. Who may frame *this* site is set below, and stays closed.
  "frame-src 'self' https: upi: intent: tez: gpay: phonepe: paytmmp: credpay:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https:",
  "frame-ancestors 'none'",
  // Only where the site is really served over https; on a local http server it
  // would stop the page loading its own files.
  ...(process.env.VERCEL ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // The older form of frame-ancestors, for browsers that only know this one.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  // Ignored by browsers over plain http, so harmless locally.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    root: path.join(__dirname),
  },
  images: {
    // The source art is PNG (18 MB across public/products alone). AVIF is
    // typically ~30% smaller than the WebP that Next serves by default; the
    // browser picks whichever it supports via content negotiation.
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
