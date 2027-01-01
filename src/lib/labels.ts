export const movementKindLabel: Record<string, string> = {
  raw_intake: "Entrada (bruto)",
  grind_raw_out: "Moagem (saída bruto)",
  grind_output: "Moagem (produção)",
  adjustment: "Ajuste manual",
  op_consume: "Consumo OP",
};

export const opStatusLabel: Record<string, string> = {
  draft: "Rascunho",
  approved: "Aprovada",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export const opStatusTone = {
  draft: "neutral",
  approved: "blue",
  completed: "green",
  cancelled: "red",
} as const;

export const recipeStatusLabel: Record<string, string> = {
  draft: "Rascunho",
  active: "Ativa",
  archived: "Arquivada",
};

export const recipeStatusTone = { draft: "amber", active: "green", archived: "neutral" } as const;

export const collectionStatusLabel: Record<string, string> = {
  draft: "Simulação",
  held: "Reservada",
  converted: "Convertida em OP",
  archived: "Arquivada",
};

export const collectionStatusTone = { draft: "neutral", held: "violet", converted: "green", archived: "neutral" } as const;
