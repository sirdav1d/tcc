import type { ComplianceDocument } from "@/types/compliance";

export function buildComplianceMetadata(document: ComplianceDocument) {
  const title = `${document.title} | cernify`;
  return {
    title,
    description: document.description,
    openGraph: { title, description: document.description, type: "website" as const },
  };
}
