"use client";

import { useFormStatus } from "react-dom";

// Botão padrão. Quando é submit dentro de um form, mostra um temporizador
// (spinner) e desabilita enquanto a ação roda — vale para todos os botões.
export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  const { pending } = useFormStatus();
  const busy = props.type === "submit" && pending;
  const styles = {
    primary: "bg-orange text-white hover:bg-orange-2",
    secondary: "bg-white border border-green/40 text-green hover:bg-emerald-50",
    danger: "bg-bordo text-white hover:opacity-90",
  };
  return (
    <button
      {...props}
      disabled={props.disabled || busy}
      aria-busy={busy}
      className={`inline-flex items-center justify-center gap-2 font-display lowercase tracking-tight px-4 py-2 text-sm disabled:opacity-60 transition-colors ${styles[variant]} ${className}`}
    >
      {busy && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/40 border-t-current" />
      )}
      {children}
    </button>
  );
}
