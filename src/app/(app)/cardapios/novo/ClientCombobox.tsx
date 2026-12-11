"use client";

import { useState } from "react";
import Link from "next/link";

interface ClientOpt {
  id: string;
  name: string;
  celiac: boolean;
  lactoseFree: boolean;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Campo de busca de cliente: digita e o sistema acha conforme a digitação.
// Grava o id no input escondido "clientId" (consumido pelo form da página).
export default function ClientCombobox({
  clients,
  defaultId,
}: {
  clients: ClientOpt[];
  defaultId?: string;
}) {
  const selected = clients.find((c) => c.id === defaultId);
  const [query, setQuery] = useState(selected?.name ?? "");
  const [clientId, setClientId] = useState(defaultId ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const q = norm(query.trim());
  const matches = (q ? clients.filter((c) => norm(c.name).includes(q)) : clients).slice(0, 8);

  const choose = (c: ClientOpt) => {
    setClientId(c.id);
    setQuery(c.name);
    setOpen(false);
  };

  const tag = (c: ClientOpt) =>
    `${c.celiac ? " · sem glúten" : ""}${c.lactoseFree ? " · sem lactose" : ""}`;

  return (
    <div className="relative">
      <input type="hidden" name="clientId" value={clientId} />
      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setClientId(""); // limpa a seleção ao editar
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            choose(matches[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder="Digite o nome do cliente..."
        autoComplete="off"
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
      />

      {open && matches.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full max-h-60 overflow-auto bg-white border border-slate-200 shadow-lg">
          {matches.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(c);
                }}
                className={`w-full text-left px-3 py-2 text-sm ${
                  i === active ? "bg-emerald-50 text-green" : "hover:bg-slate-50"
                }`}
              >
                {c.name}
                <span className="text-slate-400">{tag(c)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && q && matches.length === 0 && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 shadow-lg px-3 py-2 text-sm text-slate-500">
          Nenhum cliente encontrado.{" "}
          <Link href="/clientes" className="text-orange font-medium hover:underline">
            Cadastrar cliente
          </Link>
        </div>
      )}
    </div>
  );
}
