"use client";

import { Button } from "@/components/ui";

// "Novo cardápio": re-sorteia os pratos gerando novas opções, mantendo as
// gramaturas (medidas) já definidas. O temporizador vem do próprio Button.
export default function RegenerateButton({ disabled }: { disabled?: boolean }) {
  return (
    <Button type="submit" variant="secondary" className="w-full" disabled={disabled}>
      🔄 Novo cardápio (novas opções)
    </Button>
  );
}
