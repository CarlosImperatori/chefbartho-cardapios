"use client";

import { useTransition } from "react";
import { deleteMenu } from "../actions";

// Botão de excluir cardápio com confirmação (usado na lista). Só aparece p/ ADMIN.
export default function DeleteMenuButton({
  menuId,
  clientName,
}: {
  menuId: string;
  clientName: string;
}) {
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) => {
        if (
          confirm(
            `Excluir o cardápio de ${clientName}? Esta ação não pode ser desfeita.`,
          )
        ) {
          start(() => deleteMenu(fd));
        }
      }}
    >
      <input type="hidden" name="menuId" value={menuId} />
      <button
        type="submit"
        disabled={pending}
        className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
        title="Excluir cardápio"
      >
        {pending ? "Excluindo…" : "🗑 Excluir"}
      </button>
    </form>
  );
}
