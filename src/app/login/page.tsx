import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import LoginForm from "./LoginForm";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <div className="flex-1 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white border border-slate-200 p-8">
        <div className="text-center mb-6">
          <div className="mx-auto mb-3 h-12 w-12 bg-orange text-white grid place-items-center text-xl font-display">
            CB
          </div>
          <h1 className="text-xl lowercase text-green">chef barthô</h1>
          <p className="eyebrow text-sage mt-1">sistema de cardápios</p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
