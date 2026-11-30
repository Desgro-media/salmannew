import type { NextConfig } from "next";
import path from "node:path";

const isDev = process.env.NODE_ENV === "development";

// What pages may load, and from where. The strict part is which *scripts* may
// load: this site's own, Razorpay (checkout) and Meta (pixel). A new outside
// script has to be listed here, or the browser blocks it. The other firm rules
// are that nobody may frame this site, and that plugins and a changed base
// address are refused.
//
// Where pages may send data, fetch images and open frames is left open to any
// https address on purpose, because those lists are not ours to know. The Meta
// pixel's settings (changed inside Meta, with no deploy) add the servers it
// reports to, and paying moves through bank, wallet and UPI app pages. A missing
// entry would silently lose ad tracking or a sale.
//
// script-src still allows inline scripts: Next.js puts its own on every page, and
// the alternative (a per-request nonce) would end page caching for the whole
// shop. So this is not a cure for injected inline script. That is what rendering
// everything as text is for.
//
// Razorpay's and Meta's scripts have no integrity hash on purpose: both are
// updated in place by their owners, and a pinned hash would break checkout.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://*.razorpay.com https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https:${isDev ? " ws:" : ""}`,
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
  // Camera and location are left alone: the payment window and the map are frames
  // that may ask for them.
  { key: "Permissions-Policy", value: "microphone=(), browsing-topics=()" },
  // Ignored by browsers over plain http, so harmless locally.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The shipping label is a PDF the browser shows in its own viewer, which a
      // strict policy can leave blank. The route only ever sends a PDF or a plain
      // image, so only the framing rule is kept. A later rule wins.
      {
        source: "/api/admin/orders/:id/label",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }],
      },
    ];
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
