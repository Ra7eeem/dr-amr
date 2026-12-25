import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  compress: true,
  allowedDevOrigins: ['127.0.0.1', 'localhost', '192.168.*'],
  /* config options here */
  experimental: {
    agentFeedback: true,
    // تفعيل كاش التنقل بين الصفحات في المتصفح (20 ثانية) لتسريع الانتقال الفوري بين التبويبات؛ ويتجدد فوراً عبر Socket.IO و router.refresh
    staleTimes: {
      dynamic: 20,
      static: 180,
    },
  },
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 't3.storage.dev',
      },
      {
        protocol: 'https',
        hostname: '**.storage.dev',
      },
    ],
  },
  async rewrites() {
    const apiBase = process.env.API_URL || 'http://localhost:4010/api/v1';
    return [
      {
        source: '/api/v1/attachments/file/:filename*',
        destination: `${apiBase}/attachments/file/:filename*`,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
