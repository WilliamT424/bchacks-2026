/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // The AI skill's Markdown files are read at runtime (src/lib/ai/skills/load.ts); ship them with the API routes.
  outputFileTracingIncludes: { "/api/**/*": ["./src/lib/ai/skills/**/*.md"] },
};

export default nextConfig;
