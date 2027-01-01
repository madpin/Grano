import { Suspense } from "react";
import { Recycle } from "lucide-react";
import { Nav, NavLinks } from "@/components/nav";
import { MobileNav } from "@/components/mobile-nav";
import { UserMenu } from "@/components/user-menu";
import { Skeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";

async function CurrentUser() {
  const user = await requireUser();
  return <UserMenu name={user.name} email={user.email} />;
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-1">
      <div className="flex size-8 items-center justify-center rounded-md bg-emerald-600 text-white">
        <Recycle className="size-4.5" />
      </div>
      <div className="leading-tight">
        <div className="font-semibold">Grano</div>
        <div className="text-[11px] text-stone-500">Manufatura circular</div>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 border-r border-stone-200 bg-white p-4 lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <Suspense fallback={<NavLinks pathname={null} />}>
            <Nav />
          </Suspense>
        </div>
        <Suspense fallback={<Skeleton className="h-12" />}>
          <CurrentUser />
        </Suspense>
      </aside>
      <header className="no-print relative flex h-14 items-center justify-between border-b border-stone-200 bg-white px-4 lg:hidden">
        <Brand />
        <Suspense fallback={null}>
          <MobileNav />
        </Suspense>
      </header>
      <main className="print-full mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
