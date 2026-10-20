export type ComplianceSection = {
  id: string;
  title: string;
  paragraphs: readonly string[];
  items?: readonly string[];
  links?: readonly { label: string; href: string }[];
};

export type ComplianceDocument = {
  title: string;
  description: string;
  introduction: readonly string[];
  sections: readonly ComplianceSection[];
};
