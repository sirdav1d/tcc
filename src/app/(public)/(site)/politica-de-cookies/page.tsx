import { DocumentPage } from "@/components/compliance/document-page";
import { COOKIES_DOCUMENT } from "@/constants/compliance/cookies";
import { buildComplianceMetadata } from "@/helpers/compliance/metadata";

export const metadata = buildComplianceMetadata(COOKIES_DOCUMENT);

export default function CookiesPage() {
  return <DocumentPage document={COOKIES_DOCUMENT} />;
}
