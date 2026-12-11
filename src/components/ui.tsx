import Link from "next/link";

export { Button } from "./Button";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl lowercase text-green">{title}</h1>
        {description && (
          <p className="text-sm text-slate-500 mt-1">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white border border-slate-200 ${className}`}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  href,
}: {
  label: string;
  value: React.ReactNode;
  href?: string;
}) {
  const inner = (
    <Card className="p-5 hover:border-green/40 transition">
      <p className="eyebrow text-slate-500">{label}</p>
      <p className="font-display text-2xl text-green mt-1">{value}</p>
    </Card>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export function LinkButton({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
}) {
  const styles = {
    primary: "bg-orange text-white hover:bg-orange-2",
    secondary: "bg-white border border-green/40 text-green hover:bg-emerald-50",
  };
  return (
    <Link
      href={href}
      className={`inline-block font-display lowercase tracking-tight px-4 py-2 text-sm transition-colors ${styles[variant]}`}
    >
      {children}
    </Link>
  );
}

export function Badge({
  children,
  color = "slate",
}: {
  children: React.ReactNode;
  color?: "slate" | "green" | "amber" | "red" | "blue" | "sky";
}) {
  const colors = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-700",
    amber: "bg-butter text-bordo",
    red: "bg-red-100 text-red-700",
    blue: "bg-emerald-50 text-sage",
    sky: "bg-blue-100 text-blue-700",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${colors[color]}`}
    >
      {children}
    </span>
  );
}
