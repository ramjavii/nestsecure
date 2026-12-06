/** @type {import('next').NextConfig} */
const nextConfig = {
  // Habilitar output standalone para Docker
  output: 'standalone',
  
  // Deshabilitar indicador de desarrollo (popup Next.js)
  devIndicators: false,
  
  // TypeScript - ignorar errores de build en desarrollo
  typescript: {
    ignoreBuildErrors: false,
  },
  
  // Imágenes - desoptimizadas para simplicidad
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'http',
        hostname: 'backend',
      },
    ],
  },
  
  // Turbopack config (Next.js 16+ usa Turbopack por defecto)
  turbopack: {},
  
  // Cabeceras de seguridad para todas las rutas.
  // (Sin CORS comodín: el frontend solo expone /api/health a sí mismo.)
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  
  // La antigua página /dashboard se unificó en /
  async redirects() {
    return [{ source: '/dashboard', destination: '/', permanent: true }];
  },
  
  // Rewrites para proxy al backend (solo en desarrollo)
  async rewrites() {
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
    // Extraer el host base sin el path
    const backendHost = backendUrl.replace('/api/v1', '');
    
    return [
      // Health check endpoint
      {
        source: '/api/health',
        destination: `${backendHost}/health`,
      },
    ];
  },
};

export default nextConfig;
