/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  outputFileTracingExcludes: {
    "*": ["./pdfs/**", "./parsed_pages/**", "./public/diagrams/**", "./public/made-easy/**", "./scripts/**"],
  },
};

export default nextConfig;
