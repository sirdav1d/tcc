import { DocumentPage } from "@/components/compliance/document-page";
import { SECURITY_DOCUMENT } from "@/constants/compliance/security";
import { buildComplianceMetadata } from "@/helpers/compliance/metadata";

export const metadata = buildComplianceMetadata(SECURITY_DOCUMENT);

export default function SecurityPage() {
  return <DocumentPage document={SECURITY_DOCUMENT} />;
}
