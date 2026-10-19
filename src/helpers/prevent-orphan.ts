export function preventOrphan(text: string): string {
  return text.replace(/\s+(\S+)\s*$/, "\u00a0$1");
}
