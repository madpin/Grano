"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function UserMenu({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-stone-100 px-2.5 py-2">
      <div className="min-w-0 text-xs">
        <div className="truncate font-medium text-stone-800">{name}</div>
        <div className="truncate text-stone-500">{email}</div>
      </div>
      <button
        type="button"
        title="Sair"
        className="rounded p-1 text-stone-500 hover:bg-stone-200 hover:text-stone-900"
        onClick={async () => {
          await authClient.signOut();
          router.push("/login");
          router.refresh();
        }}
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
