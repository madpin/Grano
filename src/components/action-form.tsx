"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/server/action";
import { cn } from "@/lib/utils";

/**
 * A form that calls a server action with its FormData, shows errors inline
 * and keeps user input on failure (unlike native form actions, which reset).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  successMessage,
  confirm,
  onSuccess,
}: {
  action: (fd: FormData) => Promise<ActionResult>;
  children: ReactNode | ((pending: boolean) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  successMessage?: string;
  confirm?: string;
  onSuccess?: (result: ActionResult) => void;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<ActionResult | null>(null);

  return (
    <form
      ref={ref}
      className={cn(className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const result = await action(fd);
          setState(result);
          if (result.ok) {
            if (resetOnSuccess) ref.current?.reset();
            onSuccess?.(result);
          }
        });
      }}
    >
      <fieldset disabled={pending} className="contents">
        {typeof children === "function" ? children(pending) : children}
      </fieldset>
      {state && !state.ok && <p className="basis-full text-sm text-red-600">{state.error}</p>}
      {state?.ok && successMessage && <p className="basis-full text-sm text-emerald-700">{successMessage}</p>}
    </form>
  );
}
