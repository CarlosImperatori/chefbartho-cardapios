import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Permite upload de comprovante/anexo (foto/PDF) via Server Action até 10 MB.
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
