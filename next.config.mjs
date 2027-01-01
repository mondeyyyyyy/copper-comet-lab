/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
  },
  headers: async () => [
    {
      source: "/(.*)",
      headers: [{ key: "X-Powered-By", value: "" }],
    },
  ],
};

export default nextConfig;
