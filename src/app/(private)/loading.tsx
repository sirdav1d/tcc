import { BrandLoader } from "@/components/brand/brand-loader";

export default function PrivateLoading() {
  return <div className="brand-loader-enter grid min-h-[60svh] flex-1 place-items-center"><BrandLoader label="Carregando" /></div>;
}
