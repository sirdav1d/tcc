type RedFlagKind = "resale" | "budget" | "delivery" | "other";

export const RESALE_WORDS = /revend|distribu|atacado/;

export function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Resale comes first: "revenda buscando preço de atacado" mentions a price but is not about the budget.
export function redFlagKind(label: string): RedFlagKind {
  const text = normalizeText(label);
  if (RESALE_WORDS.test(text)) return "resale";
  if (/orcamento|preco|valor/.test(text)) return "budget";
  return /entrega|prazo/.test(text) ? "delivery" : "other";
}
