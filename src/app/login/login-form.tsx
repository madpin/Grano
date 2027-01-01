"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <Card className="p-5">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          setPending(true);
          setError(null);
          const { error } = await authClient.signIn.email({
            email: String(fd.get("email")),
            password: String(fd.get("password")),
          });
          setPending(false);
          if (error) {
            setError(error.status === 401 ? "E-mail ou senha inválidos." : error.message || "Não foi possível entrar.");
            return;
          }
          router.push("/");
          router.refresh();
        }}
      >
        <Field label="E-mail">
          <Input name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Senha">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={pending}>
          {pending ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </Card>
  );
}
