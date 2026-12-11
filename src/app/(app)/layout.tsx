import { requireUser } from "@/lib/auth";
import { getAllowedAreas } from "@/lib/permissions";
import Sidebar from "@/components/Sidebar";
import DesktopNotifier from "@/components/DesktopNotifier";
import { logoutAction } from "@/app/actions/session";
import { roleLabel } from "@/lib/constants";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const allowedAreas = [...(await getAllowedAreas(user.role))];

  return (
    <div className="flex-1 flex">
      <aside className="hidden md:flex md:w-64 flex-col border-r border-slate-200 bg-white p-4 print:hidden">
        <div className="flex items-center gap-2.5 px-2 mb-6">
          <div className="h-9 w-9 bg-orange text-white grid place-items-center font-display text-sm">
            CB
          </div>
          <div>
            <p className="font-display text-sm lowercase leading-tight text-green">chef</p>
            <p className="eyebrow text-sage leading-tight">barthô</p>
          </div>
        </div>

        <Sidebar allowedAreas={allowedAreas} />

        <div className="mt-auto pt-4 border-t border-slate-200">
          <p className="px-3 text-sm font-medium truncate">{user.name}</p>
          <p className="px-3 text-xs text-slate-500 truncate">
            {roleLabel(user.role)}
          </p>
          <form action={logoutAction}>
            <button
              type="submit"
              className="mt-2 w-full text-left rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              ⎋ Sair
            </button>
          </form>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 md:p-8 print:p-0">{children}</main>
      <DesktopNotifier />
    </div>
  );
}
