import type { NextConfig } from "next";

// CSP moderada: permite 'unsafe-inline' en style-src y script-src porque la
// app usa estilos inline editorial intensivos y Next inyecta scripts inline
// para hidratación. img-src incluye data: y blob: para previsualización de
// fotos del wizard, y supabase para signed URLs. connect-src cubre supabase
// (cliente browser → DB/storage) + Anthropic (route handlers, no
// estrictamente necesario desde el browser pero se incluye para consistencia).
//
// Solo en desarrollo (next dev) se relaja: React requiere eval() para
// reconstruir stacks de error del servidor en el browser ('unsafe-eval' en
// script-src) y el HMR de Turbopack abre un WebSocket (ws:/wss: en
// connect-src). En producción la política queda exactamente igual.
const isDev = process.env.NODE_ENV === 'development';

const CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "img-src 'self' data: blob: https://*.supabase.co https://*.supabase.in",
  // Sentry: solo el ingest de errores (browser → envelope endpoint). No se
  // toca ninguna otra directiva — la política sigue igual de estricta.
  `connect-src 'self'${isDev ? ' ws: wss:' : ''} https://*.supabase.co https://*.supabase.in https://api.anthropic.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io`,
  "font-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  turbopack: {},
  allowedDevOrigins: ['192.168.100.100'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/public/vitrina-media/**',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.in',
        pathname: '/storage/v1/object/public/vitrina-media/**',
      },
    ],
  },
  experimental: {
    agentUpgrade: 'security',
    // Tope de body buffereado por el proxy. Default 10MB, aquí 5MB.
    // No rechaza el request automáticamente — sólo recorta. La validación
    // por foto vive en cada route handler (1.2MB c/u, 5 fotos máx).
    proxyClientMaxBodySize: '5mb',
  },
  async redirects() {
    return [
      { source: '/color', destination: '/', permanent: false },
      { source: '/color/:path*', destination: '/', permanent: false },
      { source: '/cortes', destination: '/', permanent: false },
      { source: '/cortes/:path*', destination: '/', permanent: false },
      { source: '/conocimiento', destination: '/', permanent: false },
      { source: '/conocimiento/:path*', destination: '/', permanent: false },
      { source: '/diagnostico', destination: '/', permanent: false },
      { source: '/diagnostico/:path*', destination: '/', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/c/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/s/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' },
        ],
      },
      {
        // Invitaciones de equipo por token (#05): ni caché ni indexación.
        source: '/unirse/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: CSP },
          { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
};

export default nextConfig;
