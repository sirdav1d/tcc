import { DocumentPage } from "@/components/compliance/document-page";
import { TERMS_DOCUMENT } from "@/constants/compliance/terms";
import { buildComplianceMetadata } from "@/helpers/compliance/metadata";

export const metadata = buildComplianceMetadata(TERMS_DOCUMENT);

export default function TermsPage() {
  return <DocumentPage document={TERMS_DOCUMENT} />;
}
