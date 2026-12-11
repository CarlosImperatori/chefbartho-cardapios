"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavItem {
  area: string; // chave em AREAS
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
}

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operação",
    items: [
      { area: "dashboard", href: "/", label: "Início", icon: "🏠", exact: true },
      { area: "cardapios", href: "/cardapios", label: "Cardápios", icon: "📋" },
      { area: "clientes", href: "/clientes", label: "Clientes", icon: "👥" },
      { area: "renovacoes", href: "/renovacoes", label: "Renovações", icon: "🔔" },
      { area: "relatorios", href: "/relatorios", label: "Relatórios", icon: "📊" },
    ],
  },
  {
    title: "Produção",
    items: [
      { area: "producao_ordens", href: "/producao/ordens", label: "Ordens de produção", icon: "🍳" },
      { area: "producao_insumos", href: "/producao", label: "Relação de insumos", icon: "🥘", exact: true },
    ],
  },
  {
    title: "Cadastros",
    items: [
      { area: "ingredientes", href: "/ingredientes", label: "Ingredientes", icon: "🥦" },
      { area: "preparacoes", href: "/preparacoes", label: "Preparações", icon: "🍲" },
      { area: "nutricionistas", href: "/nutricionistas", label: "Nutricionistas", icon: "🥗" },
      { area: "integracoes", href: "/integracoes", label: "Integrações", icon: "🔌" },
      { area: "usuarios", href: "/usuarios", label: "Usuários", icon: "🔐" },
    ],
  },
];

export default function Sidebar({ allowedAreas }: { allowedAreas: string[] }) {
  const pathname = usePathname();
  const allowed = new Set(allowedAreas);
  const isActive = (item: NavItem) =>
    item.exact || item.href === "/"
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(item.href + "/");

  return (
    <nav className="flex flex-col gap-5">
      {SECTIONS.map((section) => {
        const items = section.items.filter((i) => allowed.has(i.area));
        if (items.length === 0) return null;
        return (
          <div key={section.title}>
            <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {section.title}
            </p>
            <ul className="space-y-0.5">
              {items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive(item)
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <span aria-hidden>{item.icon}</span>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
