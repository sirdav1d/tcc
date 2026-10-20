import { DocumentPage } from "@/components/compliance/document-page";
import { PRIVACY_DOCUMENT } from "@/constants/compliance/privacy";
import { buildComplianceMetadata } from "@/helpers/compliance/metadata";

export const metadata = buildComplianceMetadata(PRIVACY_DOCUMENT);

export default function PrivacyPage() {
  return <DocumentPage document={PRIVACY_DOCUMENT} />;
}
