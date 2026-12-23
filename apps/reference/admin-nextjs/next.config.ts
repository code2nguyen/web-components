import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // `pg` is loaded by Node, not bundled.
  serverExternalPackages: ['pg'],
}

export default nextConfig
