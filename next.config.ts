import type { NextConfig } from 'next';

const config: NextConfig = {
  devIndicators: false,
  // The dev cache can remember a package as missing after npm install has added it.
  // Next keeps this much of a request before proxy.ts can refuse it, so it stays small. Large files go around it: lib/upload.ts.
  experimental: { turbopackFileSystemCacheForDev: false, proxyClientMaxBodySize: '2mb' },
  // The page that takes the music out of a song may use all cores of the computer only when nothing from elsewhere is on it.
  headers: async () => [
    { source: '/studio/:id/voice', headers: [{ key: 'cross-origin-opener-policy', value: 'same-origin' }, { key: 'cross-origin-embedder-policy', value: 'require-corp' }] },
    { source: '/_next/static/:path*', headers: [{ key: 'cross-origin-embedder-policy', value: 'require-corp' }] },
    { source: '/api/studio/engine/:path*', headers: [{ key: 'cross-origin-embedder-policy', value: 'require-corp' }] },
  ],
  // Without this, a lockfile in a parent folder can be taken for the project root.
  turbopack: { root: import.meta.dirname },
};

export default config;
