import type { Metadata } from "next";
import { Recycle } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="flex size-11 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Recycle className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Grano</h1>
          <p className="text-sm text-stone-500">Gestão de manufatura circular</p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
