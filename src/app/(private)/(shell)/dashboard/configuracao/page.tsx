import { permanentRedirect } from "next/navigation";
import { COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";

export default function LegacyCompanyContextPage() {
  permanentRedirect(COMPANY_CONTEXT_PATH);
}
