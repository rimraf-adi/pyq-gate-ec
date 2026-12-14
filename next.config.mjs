/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  outputFileTracingExcludes: {
    "*": ["./pdfs/**", "./parsed_pages/**", "./public/diagrams/**", "./scripts/**"],
  },
};

export default nextConfig;
