# Grano — Gestão de Manufatura Circular (Acetato Reciclado)

Sistema interno para transformar um estoque escasso e variável de resíduos de acetato em uma linha de produção
orientada a lançamentos. Veja a visão de produto em [`visao.md`](./visao.md).

## Módulos

| Módulo | Rotas |
| --- | --- |
| Beneficiamento e estoque (entrada por fornecedor/cor → moagem por peneira → matriz Cor × Granulometria) | `/entradas`, `/moagem`, `/estoque` |
| Engenharia de produto (Bases compartilhadas + Cores de Efeito, formatos de placa configuráveis) | `/bases`, `/receitas` |
| PCP — Ordens de Produção multiproduto, consolidação de bases, picking list imprimível | `/ops` |
| Simulador em tempo real (capacidade máxima + gargalo, simulação de coleção com reserva virtual) | `/simulador` |
| Rastreabilidade ESG (por fornecedor, cliente, coleção; exportação CSV) | `/esg` |
| Parâmetros (cores, granulometrias, formatos, fornecedores, usuários) | `/config` |

### Regras de estoque

- O estoque é um **razão** (`stock_movements`): saldo físico = soma dos lançamentos. Nada é sobrescrito.
- Massas em **gramas inteiras**; percentuais em **pontos-base** (10000 = 100%). Divisões usam o método do maior resto,
  então as parcelas sempre somam o total exato.
- **OP**: `Rascunho → Aprovada` (reserva exatamente os gramas consolidados, lista congelada) `→ Concluída` (reserva vira
  baixa no razão). Cancelar libera a reserva. Disponível para OPs = físico − reservas de OPs.
- **Coleção reservada** (simulador): reserva "suave" — aparece como reservada para outras simulações, mas não bloqueia OPs.

## Stack

Next.js 16 (App Router, Server Actions, Cache Components) · Drizzle ORM + Postgres (`pg`) · better-auth
(e-mail/senha, sem cadastro público) · Tailwind CSS 4 · Vitest. Hospedagem: Vercel + Neon Postgres (planos gratuitos).

## Desenvolvimento local

```bash
pnpm install
docker compose up -d                 # Postgres em localhost:5433
cp .env.example .env.local           # ajuste BETTER_AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
pnpm db:migrate
pnpm db:seed --demo                  # catálogos + admin + dados de exemplo (visão §4)
pnpm dev
```

Sem `--demo`, o seed cria apenas as 7 granulometrias, o formato 230×230 mm / 500 g e o usuário administrador.

### Testes

```bash
pnpm test        # domínio puro (consolidação, arredondamento, capacidade, coleção) — inclui o exemplo da visão §4
pnpm test:db     # fluxo completo contra o Postgres local (transação revertida ao final)
pnpm lint && pnpm typecheck && pnpm build
```

### Alterando o schema

Edite `src/db/schema.ts`, depois `pnpm db:generate --name <descricao>` e `pnpm db:migrate`.

## Deploy (Vercel + Neon)

1. `npx vercel link` e adicione o Postgres Neon pelo Vercel Marketplace (Storage → Neon). Isso injeta `DATABASE_URL`.
2. Defina as variáveis: `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) e, opcionalmente, `BETTER_AUTH_URL`
   (URL pública; se omitida usa a URL de produção do Vercel).
3. Rode as migrações e o seed apontando para o Neon:
   `DATABASE_URL=<neon-url> ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm db:migrate && pnpm db:seed`
4. `npx vercel deploy --prod` (ou conecte o repositório GitHub no Vercel para deploy automático a cada push).

> O plano Hobby do Vercel é destinado a uso pessoal/não comercial. Para uso comercial, o plano Pro é o indicado.
