const programmeAddresses = require('./src/data/programme_addresses.json')

// The live site's address comes from Vercel's own record of its domain, so that a forgotten
// setting cannot put a dead address in emails. Everywhere else it is NEXTAUTH_URL.
const siteUrl =
  process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.NEXTAUTH_URL

/** @type {import('next').NextConfig} */
const nextConfig = {
    // No files written into the repository by the development server
    agentRules: false,
    experimental: {
      agentUpgrade: false,
      serverActions: {
        bodySizeLimit: '12mb',
      },
    },
    // Server-only knowledge files read at runtime with fs (Massichat, workout suggestions).
    // They live outside public/ so they are never served; ship them with the API functions.
    outputFileTracingIncludes: {
      '/api/**/*': ['./data/knowledge/**/*'],
    },
    // Without this, Next.js guesses the root from any other lockfile it finds in a parent folder
    outputFileTracingRoot: __dirname,
  
    // Security headers for safety-first approach
    async headers() {
      const isProd = process.env.NODE_ENV === 'production'
      // Build a shared CSP value
      // Google AdSense. Google only supports a nonce-based CSP because these hosts can change,
      // but nonces would make every page dynamic. If ads stop, look for CSP errors in the console.
      const adHosts = [
        'https://*.googlesyndication.com',
        'https://*.doubleclick.net',
        'https://*.googleadservices.com',
        'https://*.googletagservices.com',
        'https://*.adtrafficquality.google',
        'https://fundingchoicesmessages.google.com',
        'https://www.google.com',
        'https://www.gstatic.com',
      ].join(' ')
      const cspValue = [
        "default-src 'self'",
        "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://connect.facebook.net https://accounts.google.com https://apis.google.com " + adHosts,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https: https://i.ytimg.com https://*.tile.openstreetmap.org",
        "font-src 'self'",
        "connect-src 'self' https://api.openai.com https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com https://www.facebook.com https://graph.facebook.com https://www.linkedin.com https://api.linkedin.com https://*.tile.openstreetmap.org " + adHosts,
        "frame-src 'self' https://accounts.google.com https://www.facebook.com https://staticxx.facebook.com https://www.linkedin.com " + adHosts,
        "form-action 'self' https://accounts.google.com https://www.facebook.com https://www.linkedin.com",
        "worker-src 'self' blob:",
      ].join('; ')
      return [
        {
          source: '/(.*)',
          headers: [
            // Prevent clickjacking
            {
              key: 'X-Frame-Options',
              value: 'DENY',
            },
            // XSS Protection
            {
              key: 'X-XSS-Protection',
              value: '1; mode=block',
            },
            // Prevent MIME type sniffing
            {
              key: 'X-Content-Type-Options',
              value: 'nosniff',
            },
            // Referrer Policy for privacy
            {
              key: 'Referrer-Policy',
              value: 'strict-origin-when-cross-origin',
            },
            // Content Security Policy
            // In production, enforce CSP; in development, use Report-Only for easier debugging
            isProd
              ? { key: 'Content-Security-Policy', value: cspValue }
              : { key: 'Content-Security-Policy-Report-Only', value: cspValue },
          ],
        },
        // Only the canonical host may be indexed. Every other host that serves this app
        // (massimino.vercel.app, preview deployments, a hosting provider's temporary URL)
        // tells search engines not to index it.
        {
          source: '/:path*',
          missing: [{ type: 'host', value: 'massimino.fitness' }],
          headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
        },
      ];
    },
  
    // Image optimization
    images: {
      // Disable image optimization during development to avoid 400s when sharp is unavailable
      unoptimized: process.env.NODE_ENV !== 'production',
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'lh3.googleusercontent.com', // Google OAuth profile images
        },
        {
          protocol: 'https',
          hostname: 'avatars.githubusercontent.com', // GitHub profile images (backup auth)
        },
        {
          protocol: 'https',
          hostname: 'static.exercisedb.dev', // ExerciseDB exercise images/GIFs
        },
        {
          protocol: 'https',
          hostname: 'images.pexels.com', // Pexels stock photos
        },
      ],
      formats: ['image/webp', 'image/avif'],
    },
    // Environment variables validation
    env: {
      CUSTOM_KEY: process.env.NODE_ENV,
      NEXTAUTH_URL: siteUrl,
    },
  
    // Redirects for safety
    async redirects() {
      const redirects = [
        // One canonical host: www redirects to the apex
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'www.massimino.fitness' }],
          destination: 'https://massimino.fitness/:path*',
          permanent: true,
        },
        // Redirect HTTP to HTTPS in production
        ...(process.env.NODE_ENV === 'production'
          ? [
              {
                source: '/(.*)',
                has: [
                  {
                    type: 'header',
                    key: 'x-forwarded-proto',
                    value: 'http',
                  },
                ],
                destination: 'https://:host/:path*',
                permanent: true,
              },
            ]
          : []),
        // Three programmes are stored under the name of a third party; their address leaves it out
        // (two rules: with one, Vercel leaves a slash at the end)
        { source: '/workout-log/programs/nasm-:name', destination: '/workout-log/programs/:name', permanent: true },
        { source: '/workout-log/programs/nasm-:name/join', destination: '/workout-log/programs/:name/join', permanent: true },
        // Thirteen programmes are stored under a code; their address says what they are
        ...Object.entries(programmeAddresses).flatMap(([id, address]) =>
          ['', '/join'].map((end) => ({
            source: `/workout-log/programs/${id}${end}`,
            destination: `/workout-log/programs/${address}${end}`,
            permanent: true,
          }))
        ),
        // Redirect missing /bio routes to /login
        {
          source: '/bio/signup',
          destination: '/signup',
          permanent: false,
        },
        {
          source: '/bio/forgot-password',
          destination: '/forgot-password',
          permanent: false,
        },
        // Old registration URL (e.g. links in bio pages and emails)
        {
          source: '/register',
          destination: '/signup',
          permanent: true,
        },
        // The dashboard AI Coach and Massichat were the same chat; one page now
        {
          source: '/dashboard/ai-coach',
          destination: '/massichat',
          permanent: true,
        },
        // A program that asks for the vocabulary as data gets the file; a person gets the page
        ...['/vocabulary', '/vocabulary/:path*', '/ontology'].flatMap((source) => [
          { source, has: [{ type: 'header', key: 'accept', value: '.*text/turtle.*' }], destination: '/ontology/massimino.ttl', statusCode: 303 },
          { source, has: [{ type: 'header', key: 'accept', value: '.*application/ld\\+json.*' }], destination: '/ontology/massimino.jsonld', statusCode: 303 },
        ]),
        // Bare usernames (massimino.fitness/{username}) are handled by src/app/[username]/page.tsx,
        // which only redirects when the username exists and 404s otherwise.
      ];
      return redirects;
    },
  
    // The other half of the redirect above: the clean address answers with the stored programme
    async rewrites() {
      return [
        {
          source: '/workout-log/programs/:name(fat-loss-program|muscle-gain-program|performance-program)/:rest*',
          destination: '/workout-log/programs/nasm-:name/:rest*',
        },
        ...Object.entries(programmeAddresses).map(([id, address]) => ({
          source: `/workout-log/programs/${address}/:rest*`,
          destination: `/workout-log/programs/${id}/:rest*`,
        })),
      ];
    },
  
    // Logging configuration
    logging: {
      fetches: {
        fullUrl: process.env.NODE_ENV === 'development',
      },
    },
  
    // Disable powered by header for security
    poweredByHeader: false,
  
    // Enable strict mode
    reactStrictMode: true,
  
    // SWC minifier is enabled by default in Next.js 15
  
    // TypeScript configuration
    typescript: {
      // Type checking is handled by CI/CD pipeline
      ignoreBuildErrors: false,
    },
  };
  
  module.exports = nextConfig;
