"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Beaker,
  Boxes,
  ClipboardList,
  Cog,
  DatabaseBackup,
  FlaskConical,
  Gauge,
  GraduationCap,
  Layers,
  Leaf,
  PackagePlus,
  Recycle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "Painel", icon: Gauge },
  { href: "/estoque", label: "Estoque", icon: Boxes },
  { href: "/entradas", label: "Entradas", icon: PackagePlus },
  { href: "/moagem", label: "Moagem", icon: Recycle },
  { href: "/bases", label: "Bases", icon: Layers },
  { href: "/receitas", label: "Receitas", icon: Beaker },
  { href: "/ops", label: "Ordens de Produção", icon: ClipboardList },
  { href: "/simulador", label: "Simulador", icon: FlaskConical },
  { href: "/esg", label: "ESG", icon: Leaf },
  { href: "/config", label: "Configurações", icon: Cog },
  { href: "/backup", label: "Backup", icon: DatabaseBackup },
  { href: "/tutorial", label: "Tutorial", icon: GraduationCap },
];

export function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return <NavLinks pathname={pathname} onNavigate={onNavigate} />;
}

/** Pure link list; with pathname=null it renders without an active item (Suspense fallback). */
export function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname !== null && (href === "/" ? pathname === "/" : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
              active ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
