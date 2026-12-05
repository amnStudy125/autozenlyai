import { join } from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server output for GCP Cloud Run container deploys.
  output: 'standalone',
  outputFileTracingRoot: join(import.meta.dirname, '..', '..'),
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: [
    '@autozenly/core',
    '@autozenly/pipeline',
    '@autozenly/adapters',
    '@autozenly/remotion',
    '@autozenly/repo-mongo',
  ],
};

export default nextConfig;
