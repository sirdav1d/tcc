import type { NextConfig } from "next";
import { SIMULATOR_PATH } from "./src/constants/simulation";

const nextConfig: NextConfig = {
  redirects() {
    return [{ source: "/sdr", destination: SIMULATOR_PATH, permanent: true }];
  },
     turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
