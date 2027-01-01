"use client";

import { Button } from "@/components/ui";

/** Submit button for ActionForm rows (pending state comes from the fieldset). */
export function SaveButton({ label = "Salvar" }: { label?: string }) {
  return (
    <Button type="submit" size="sm" variant={label === "Salvar" ? "secondary" : "primary"}>
      {label}
    </Button>
  );
}
