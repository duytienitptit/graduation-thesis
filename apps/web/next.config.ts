import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

// One .env at the repo root, shared with the API.
loadEnvConfig(resolve(process.cwd(), '../..'));

const nextConfig: NextConfig = {
  turbopack: { root: resolve(process.cwd(), '../..') },
  // The dev server also answers on 127.0.0.1, for a second login beside localhost.
  allowedDevOrigins: ['localhost', '127.0.0.1'],
};

export default nextConfig;
