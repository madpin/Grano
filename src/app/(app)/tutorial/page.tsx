import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CircleCheck,
  Clock,
  Lightbulb,
  ListOrdered,
  Scale,
  ScrollText,
  Sparkles,
  Workflow,
} from "lucide-react";
import { Badge, buttonClass } from "@/components/ui";
import { cn } from "@/lib/utils";
import { overviewShot, steps, type Step } from "./steps";

export const metadata: Metadata = { title: "Tutorial" };

const accents: Record<Step["accent"], { badge: string; soft: string }> = {
  stone: { badge: "bg-stone-800 text-white", soft: "bg-stone-100 text-stone-700" },
  emerald: { badge: "bg-emerald-600 text-white", soft: "bg-emerald-50 text-emerald-700" },
  sky: { badge: "bg-sky-600 text-white", soft: "bg-sky-50 text-sky-700" },
  amber: { badge: "bg-amber-500 text-white", soft: "bg-amber-50 text-amber-700" },
  violet: { badge: "bg-violet-600 text-white", soft: "bg-violet-50 text-violet-700" },
  rose: { badge: "bg-rose-500 text-white", soft: "bg-rose-50 text-rose-700" },
  teal: { badge: "bg-teal-600 text-white", soft: "bg-teal-50 text-teal-700" },
};

const flow = ["Entrada", "Moagem", "Estoque", "Bases + Receitas", "Simulador", "Ordem de Produção", "ESG"];

export default function Page() {
  return (
    <div className="flex flex-col gap-10">
      <Hero />
      <Concepts />
      <div className="grid gap-10 xl:grid-cols-[14rem_1fr]">
        <Toc />
        <div className="flex min-w-0 flex-col gap-14">
          {steps.map((s, i) => (
            <StepSection key={s.id} step={s} n={i + 1} />
          ))}
          <Finish />
        </div>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-6 text-white shadow-lg sm:p-10">
      <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 size-80 rounded-full bg-teal-300/20 blur-3xl" />
      <div className="relative flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-100">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
            <BookOpenCheck className="size-3.5" /> Guia de início
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
            <Clock className="size-3.5" /> 10 minutos
          </span>
        </div>
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Bem-vindo ao Grano</h1>
          <p className="mt-3 text-base text-emerald-50/90 sm:text-lg">
            Do resíduo que chega pela porta até a placa pronta — e a prova do impacto ambiental. Este guia mostra cada
            processo, na ordem em que acontece na fábrica, e <strong className="text-white">o que o sistema faz</strong>{" "}
            quando você registra cada um.
          </p>
        </div>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-sm">
          {flow.map((f, i) => (
            <li key={f} className="flex items-center gap-1.5">
              <span className="rounded-md bg-white/15 px-2.5 py-1 font-medium ring-1 ring-white/20 backdrop-blur">{f}</span>
              {i < flow.length - 1 && <ArrowRight className="size-3.5 text-emerald-200" />}
            </li>
          ))}
        </ol>
        <div>
          <a href="#passo-1" className="inline-flex h-10 items-center gap-2 rounded-md bg-white px-4 text-sm font-semibold text-emerald-800 shadow hover:bg-emerald-50">
            Começar pelo passo 1 <ArrowRight className="size-4" />
          </a>
        </div>
      </div>
    </section>
  );
}

function Concepts() {
  const items = [
    {
      icon: ScrollText,
      title: "Tudo é um lançamento",
      text: "O estoque é um razão: cada entrada, moagem, ajuste ou consumo vira uma linha. O saldo é a soma — nada é apagado ou sobrescrito.",
    },
    {
      icon: Scale,
      title: "Bruto × moído",
      text: "Resíduo recebido é estoque bruto. Só depois da moagem ele vira estoque moído por granulometria e pode entrar em receitas.",
    },
    {
      icon: Workflow,
      title: "Físico, reservado, disponível",
      text: "Físico é o que existe. OPs aprovadas e coleções reservam parte dele. Disponível é o que sobra livre para novos planos.",
    },
    {
      icon: Sparkles,
      title: "Gramas exatos",
      text: "Massas em gramas inteiros e divisões pelo maior resto: as parcelas de uma OP sempre somam exatamente o total.",
    },
  ];
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-stone-900">Quatro ideias para entender tudo</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {items.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Icon className="size-4.5" />
            </div>
            <h3 className="font-semibold text-stone-900">{title}</h3>
            <p className="mt-1 text-sm text-stone-600">{text}</p>
          </div>
        ))}
      </div>
      <Frame src={overviewShot.src} path="/" caption={overviewShot.caption} />
    </section>
  );
}

function Toc() {
  return (
    <nav className="hidden xl:block">
      <div className="sticky top-8 flex flex-col gap-1 rounded-xl border border-stone-200 bg-white p-3 shadow-xs">
        <div className="mb-1 flex items-center gap-1.5 px-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">
          <ListOrdered className="size-3.5" /> Passo a passo
        </div>
        {steps.map((s, i) => (
          <a key={s.id} href={`#passo-${i + 1}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-stone-600 hover:bg-stone-100 hover:text-stone-900">
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold", accents[s.accent].badge)}>
              {i + 1}
            </span>
            <span className="leading-tight">{s.title}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

function StepSection({ step, n }: { step: Step; n: number }) {
  const a = accents[step.accent];
  const Icon = step.icon;
  return (
    <section id={`passo-${n}`} className="scroll-mt-6">
      <div className="mb-4 flex flex-wrap items-start gap-4">
        <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold shadow-sm", a.badge)}>{n}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-stone-900">{step.title}</h2>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", a.soft)}>
              <Icon className="size-3.5" /> {step.who}
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-stone-600">{step.summary}</p>
        </div>
        <Link href={step.href} className={buttonClass("secondary", "sm")}>
          {step.linkLabel} <ArrowRight className="size-3.5" />
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <h3 className="mb-3 text-xs font-semibold tracking-wide text-stone-500 uppercase">Como fazer</h3>
          <ol className="flex flex-col gap-2.5">
            {step.how.map((h, i) => (
              <li key={h} className="flex gap-2.5 text-sm text-stone-700">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-stone-100 text-[11px] font-semibold text-stone-600">
                  {i + 1}
                </span>
                <span>{h}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <h3 className="mb-3 text-xs font-semibold tracking-wide text-emerald-800 uppercase">O que acontece no sistema</h3>
          <ul className="flex flex-col gap-2.5">
            {step.effects.map((e) => (
              <li key={e} className="flex gap-2 text-sm text-emerald-950">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span>{e}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {step.tip && (
        <div className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>{step.tip}</span>
        </div>
      )}

      <div className={cn("mt-5 grid gap-5", step.shots.length > 1 && "2xl:grid-cols-2")}>
        {step.shots.map((s) => (
          <Frame key={s.caption} src={s.src} path={step.href} caption={s.caption} />
        ))}
      </div>
    </section>
  );
}

/** Screenshot inside a minimal browser window frame. */
function Frame({ src, path, caption }: { src: StaticImageData; path: string; caption: string }) {
  return (
    <figure className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-md ring-1 ring-stone-900/5">
        <div className="flex items-center gap-2 border-b border-stone-200 bg-stone-100 px-3 py-2">
          <span className="size-2.5 rounded-full bg-red-400" />
          <span className="size-2.5 rounded-full bg-amber-400" />
          <span className="size-2.5 rounded-full bg-emerald-400" />
          <span className="ml-2 truncate rounded bg-white px-2 py-0.5 font-mono text-[11px] text-stone-500">grano{path}</span>
        </div>
        <Image src={src} alt={caption} placeholder="blur" sizes="(min-width: 1280px) 900px, 100vw" className="h-auto w-full" />
      </div>
      <figcaption className="text-center text-xs text-stone-500">{caption}</figcaption>
    </figure>
  );
}

function Finish() {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-xs sm:p-8">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <CircleCheck className="size-6" />
      </div>
      <h2 className="text-xl font-semibold text-stone-900">Pronto para começar!</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-stone-600">
        O ciclo completo: <Badge tone="amber">Entrada</Badge> → <Badge tone="green">Moagem</Badge> →{" "}
        <Badge tone="violet">Receita</Badge> → <Badge tone="blue">OP aprovada</Badge> → <Badge tone="green">OP concluída</Badge>. Volte
        a este guia quando quiser — ele fica no menu, em <strong>Tutorial</strong>.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/entradas" className={buttonClass("success")}>
          Registrar a primeira entrada <ArrowRight className="size-4" />
        </Link>
        <Link href="/" className={buttonClass("secondary")}>
          Ir para o Painel
        </Link>
      </div>
    </section>
  );
}
