"use client";

import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Nav } from "./nav";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button type="button" className="rounded p-1.5 hover:bg-stone-200" onClick={() => setOpen((o) => !o)} aria-label="Menu">
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      {open && (
        <div className="absolute inset-x-0 top-14 z-40 border-b border-stone-200 bg-white p-3 shadow-lg">
          <Nav onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
