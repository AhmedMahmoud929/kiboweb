import type { NextConfig } from 'next';

const config: NextConfig = {
  devIndicators: false,
  // The dev cache can remember a package as missing after npm install has added it.
  // A copy that is brought back holds every photo.
  experimental: { turbopackFileSystemCacheForDev: false, proxyClientMaxBodySize: '2gb' },
  // Without this, a lockfile in a parent folder can be taken for the project root.
  turbopack: { root: import.meta.dirname },
};

export default config;
