import type { StaticImageData } from "next/image";
import type { LucideIcon } from "lucide-react";
import {
  Beaker,
  Boxes,
  ClipboardList,
  Cog,
  DatabaseBackup,
  FlaskConical,
  Gauge,
  Layers,
  Leaf,
  PackagePlus,
  Recycle,
} from "lucide-react";
import backup from "./shots/backup.jpg";
import bases from "./shots/bases.jpg";
import config from "./shots/config.jpg";
import entradas from "./shots/entradas.jpg";
import esg from "./shots/esg.jpg";
import estoque from "./shots/estoque.jpg";
import moagem from "./shots/moagem.jpg";
import opAprovada from "./shots/op-aprovada.jpg";
import ops from "./shots/ops.jpg";
import painel from "./shots/painel.jpg";
import receita from "./shots/receita.jpg";
import receitas from "./shots/receitas.jpg";
import simulador from "./shots/simulador.jpg";

/** Screenshots are regenerated with `pnpm tutorial:screenshots` (see scripts/tutorial-screenshots.ts). */
export interface Step {
  id: string;
  title: string;
  /** Who usually does this step. */
  who: string;
  icon: LucideIcon;
  /** Tailwind accent, e.g. "emerald" — used for the number badge and icon. */
  accent: "stone" | "emerald" | "sky" | "amber" | "violet" | "rose" | "teal";
  href: string;
  linkLabel: string;
  summary: string;
  how: string[];
  /** What the system does when you save — the heart of the tutorial. */
  effects: string[];
  tip?: string;
  shots: { src: StaticImageData; caption: string }[];
}

export const steps: Step[] = [
  {
    id: "configuracoes",
    title: "Configure os cadastros",
    who: "Administrador · uma vez",
    icon: Cog,
    accent: "stone",
    href: "/config",
    linkLabel: "Abrir Configurações",
    summary:
      "Antes de tudo, cadastre o vocabulário da fábrica: cores, granulometrias (peneiras), formatos de placa, fornecedores e usuários. Todo o resto do sistema usa esses cadastros.",
    how: [
      "Em Cores, adicione cada tonalidade de resíduo que você recebe (nome + cor de exibição).",
      "Confira as 7 granulometrias — a ordem define como aparecem na matriz de estoque.",
      "Revise o formato de placa padrão (230 × 230 mm / 500 g) ou crie novos formatos.",
      "Cadastre os fornecedores (indústrias que enviam o resíduo).",
      "Administradores criam as contas dos demais usuários (não há cadastro público).",
    ],
    effects: [
      "Cores, peneiras, formatos e fornecedores passam a aparecer nos formulários de entrada, moagem, bases e receitas.",
      "O peso do formato alimenta todos os cálculos: % da receita × peso da placa = gramas por placa.",
      "Desmarcar “Ativa” esconde o item dos formulários, mas preserva todo o histórico — por isso não há botão de excluir.",
      "Alterar um peso não mexe em OPs já aprovadas: elas guardam uma cópia congelada dos valores.",
    ],
    tip: "Operadores usam todo o sistema; apenas administradores gerenciam usuários (seção Usuários) e usam a página Backup.",
    shots: [{ src: config, caption: "Configurações: cores, granulometrias, formatos e fornecedores." }],
  },
  {
    id: "entradas",
    title: "Registre a entrada de resíduos",
    who: "Recebimento · a cada lote",
    icon: PackagePlus,
    accent: "amber",
    href: "/entradas",
    linkLabel: "Abrir Entradas",
    summary:
      "Sempre que chega material, registre de qual fornecedor veio, a cor (triagem) e o peso. É o ponto de partida da rastreabilidade.",
    how: [
      "Escolha o fornecedor e a cor do material triado.",
      "Informe o peso em kg (aceita vírgula: 4,5) e a data de recebimento.",
      "Opcional: código do lote e observações.",
      "Clique em Registrar entrada.",
    ],
    effects: [
      "O peso entra no estoque BRUTO (não moído) daquela cor — coluna amarela “Bruto” da matriz de estoque.",
      "Um lançamento “Entrada (bruto)” é gravado no razão de estoque: nada é sobrescrito, o saldo é sempre a soma dos lançamentos.",
      "O material passa a contar no relatório ESG por fornecedor (kg desviados de aterro).",
      "Material bruto ainda NÃO pode ser usado em receitas: ele precisa passar pela moagem.",
    ],
    tip: "Errou? Uma entrada pode ser excluída enquanto o material dela ainda não foi moído.",
    shots: [{ src: entradas, caption: "Nova entrada: fornecedor, cor, peso e lote." }],
  },
  {
    id: "moagem",
    title: "Moa e peneire",
    who: "Beneficiamento · a cada moagem",
    icon: Recycle,
    accent: "teal",
    href: "/moagem",
    linkLabel: "Abrir Moagem",
    summary:
      "A moagem transforma o estoque bruto de uma cor em granulometrias utilizáveis. Você informa quanto entrou no moinho e quanto saiu em cada peneira.",
    how: [
      "Escolha a cor — o sistema mostra o estoque bruto disponível dela.",
      "Informe o peso que entrou no moinho.",
      "Pese o que saiu em cada peneira (Tam. 1 a Tam. 7) e preencha os campos.",
      "Confira o resumo Produzido / Perda e clique em Registrar moagem.",
    ],
    effects: [
      "Sai do estoque bruto da cor exatamente o peso de entrada (lançamento “Moagem (saída bruto)”).",
      "Entra no estoque moído, célula por célula (Cor × Granulometria), o peso de cada peneira (“Moagem (produção)”).",
      "A diferença entre entrada e saídas é registrada como perda do processo e aparece no ESG.",
      "Proteções: não é possível moer mais do que o bruto disponível, nem registrar saídas maiores que a entrada.",
    ],
    shots: [{ src: moagem, caption: "Moagem de 2 kg de Verde: 1,9 kg aproveitados e 5% de perda calculada na hora." }],
  },
  {
    id: "estoque",
    title: "Acompanhe o estoque",
    who: "Todos · consulta diária",
    icon: Boxes,
    accent: "emerald",
    href: "/estoque",
    linkLabel: "Abrir Estoque",
    summary:
      "A matriz Cor × Granulometria mostra em tempo real o que existe e o que está livre. Cada célula traz o disponível em destaque e, abaixo, físico · reservado por OPs · reservado por coleções.",
    how: [
      "Leia o número principal da célula: é o que está LIVRE para novas OPs e simulações.",
      "Use o Ajuste manual para corrigir inventário (perda, contagem), sempre com um motivo.",
      "Consulte o Histórico de movimentações para auditar qualquer saldo.",
    ],
    effects: [
      "Físico = soma de todos os lançamentos do razão (entradas, moagens, ajustes, consumos de OP).",
      "Disponível = físico − reservado por OPs aprovadas − reservas de coleções do simulador.",
      "Um ajuste vira um lançamento “Ajuste manual” com autor e motivo; ele não pode deixar a célula abaixo do que OPs aprovadas já reservaram.",
    ],
    tip: "Quanto mais verde a célula, mais material livre. A coluna amarela mostra o bruto que ainda aguarda moagem.",
    shots: [{ src: estoque, caption: "Matriz de estoque: disponível em destaque; físico, reservado em OPs (azul) e em coleções (roxo) abaixo." }],
  },
  {
    id: "bases",
    title: "Crie as Bases",
    who: "P&D · ao criar produtos",
    icon: Layers,
    accent: "sky",
    href: "/bases",
    linkLabel: "Abrir Bases",
    summary:
      "Uma Base é a pré-mistura estrutural (ex.: Base Oceano = 70% Cristal Tam. 4 + 30% Azul Tam. 4) compartilhada por várias receitas.",
    how: [
      "Clique em Nova base e dê um nome.",
      "Adicione componentes Cor × Granulometria com suas porcentagens.",
      "As porcentagens da base precisam somar 100%.",
    ],
    effects: [
      "A base fica disponível para qualquer receita.",
      "Na OP, todas as receitas com a mesma base geram UMA única ordem de mistura com o volume somado — menos setup e cor uniforme no lote.",
      "Editar a base atualiza as receitas que a usam; OPs já aprovadas mantêm a composição congelada.",
    ],
    shots: [{ src: bases, caption: "Base Oceano: 70% Cristal + 30% Azul, ambos Tam. 4." }],
  },
  {
    id: "receitas",
    title: "Monte as Receitas",
    who: "P&D · ao criar produtos",
    icon: Beaker,
    accent: "violet",
    href: "/receitas",
    linkLabel: "Abrir Receitas",
    summary:
      "A receita é a ficha técnica da placa: formato + % de Base + Cores de Efeito. Ex.: Placa Coral = 80% Base Oceano + 12% Laranja Tam. 3 + 8% Branco Tam. 1.",
    how: [
      "Escolha o formato de placa (define o peso em gramas).",
      "Escolha a base e quanto da placa ela ocupa (%).",
      "Adicione as cores de efeito; base + efeitos = 100%.",
      "Defina o status: Rascunho (em teste), Ativa (em linha) ou Arquivada.",
    ],
    effects: [
      "O sistema converte as % em gramas por placa e calcula na hora a CAPACIDADE MÁXIMA: quantas placas o estoque livre permite.",
      "Ele aponta o GARGALO — a cor/granulometria que acaba primeiro.",
      "Receitas ativas aparecem no Painel (ordenadas pela menor capacidade) e nas OPs; rascunhos só entram em OPs se você marcar “mostrar receitas em rascunho” na OP.",
    ],
    shots: [
      { src: receitas, caption: "Lista de receitas com capacidade e gargalo em tempo real." },
      { src: receita, caption: "Ficha técnica da Placa Coral: composição, gramas por placa e capacidade." },
    ],
  },
  {
    id: "simulador",
    title: "Simule coleções",
    who: "Marketing / P&D · antes de lançar",
    icon: FlaskConical,
    accent: "rose",
    href: "/simulador",
    linkLabel: "Abrir Simulador",
    summary:
      "Monte um lançamento inteiro (várias receitas e quantidades) e veja se o estoque real comporta a demanda combinada — antes de prometer ao cliente.",
    how: [
      "Em Simulação de coleção, clique em Nova, dê um nome e adicione receitas com quantidades.",
      "A tabela Demanda combinada × estoque livre mostra o que falta, célula por célula.",
      "Salvar e reservar segura o material para esta coleção.",
      "Quando for produzir, clique em Converter em OP. Na aba Nova receita você testa composições antes de criá-las.",
    ],
    effects: [
      "Salvar apenas grava a simulação; nada é reservado.",
      "Reservar cria uma reserva “suave”: outras simulações passam a ver o material como ocupado, mas OPs continuam podendo usá-lo.",
      "Converter em OP cria uma OP em rascunho com as mesmas receitas e libera a reserva suave da coleção.",
      "A tela atualiza sozinha: se alguém registrar uma moagem ou aprovar uma OP, os números mudam em segundos.",
    ],
    shots: [{ src: simulador, caption: "Coleção Outono reservada: a demanda combinada cabe no estoque livre." }],
  },
  {
    id: "ops",
    title: "Produza com Ordens de Produção",
    who: "PCP / fábrica · a cada lote",
    icon: ClipboardList,
    accent: "sky",
    href: "/ops",
    linkLabel: "Abrir Ordens de Produção",
    summary:
      "A OP agrupa várias receitas e quantidades. O ciclo é: Rascunho → Aprovada → Concluída (ou Cancelada).",
    how: [
      "Nova OP: informe cliente, receitas e quantidade de placas.",
      "Aprovar e reservar: o sistema confere o estoque disponível.",
      "Imprima a lista de separação e siga as etapas na fábrica.",
      "Ao terminar a prensagem, clique em Concluir produção.",
    ],
    effects: [
      "RASCUNHO: pode ser editado ou excluído à vontade; nenhum grama é reservado.",
      "APROVAR: se faltar material, o sistema lista as faltas e não aprova. Se houver, reserva exatamente os gramas consolidados e congela a lista de separação.",
      "A lista traz a Etapa 1 (misturar cada base UMA vez com o total somado) e a Etapa 2 (potes de cores de efeito por receita).",
      "CONCLUIR: a reserva vira baixa definitiva no razão (“Consumo OP”); o estoque físico diminui e as placas contam no ESG.",
      "CANCELAR: libera toda a reserva; o material volta a ficar disponível.",
    ],
    tip: "Como a aprovação reserva o material, o Simulador e as outras OPs deixam de contar com ele no mesmo instante.",
    shots: [
      { src: ops, caption: "Ordens de Produção em cada etapa do ciclo." },
      { src: opAprovada, caption: "OP aprovada: 4,8 kg de Base Oceano misturados de uma vez, potes de efeito e reserva de estoque." },
    ],
  },
  {
    id: "esg",
    title: "Comprove o impacto (ESG)",
    who: "Gestão / comercial · relatórios",
    icon: Leaf,
    accent: "emerald",
    href: "/esg",
    linkLabel: "Abrir ESG",
    summary:
      "Como cada grama é registrado, o sistema gera dados auditáveis: quanto resíduo entrou, de quem, quanto virou placa e para quem.",
    how: [
      "Filtre um período (de / até) ou deixe em branco para o histórico todo.",
      "Veja os totais por fornecedor, por cliente e por coleção.",
      "Clique em Exportar CSV para enviar a clientes, investidores ou auditorias.",
    ],
    effects: [
      "As entradas alimentam “kg recebidos por fornecedor”.",
      "As moagens mostram aproveitamento e perda do beneficiamento.",
      "Somente OPs CONCLUÍDAS entram como material transformado em placas.",
    ],
    shots: [{ src: esg, caption: "Rastreabilidade ESG por fornecedor, cliente e coleção." }],
  },
  {
    id: "backup",
    title: "Faça backups",
    who: "Administrador · semanal",
    icon: DatabaseBackup,
    accent: "stone",
    href: "/backup",
    linkLabel: "Abrir Backup",
    summary:
      "Exporte uma cópia completa e versionada dos dados. Se precisar, restaure-a — por exemplo para migrar de servidor ou desfazer um erro grave.",
    how: [
      "Clique em Baixar backup (.json.gz) e guarde o arquivo em local seguro.",
      "Para restaurar, arraste o arquivo na área Restaurar backup.",
      "Confira a prévia (data, versão e quantidade de registros atual × backup).",
      "Digite RESTAURAR e confirme.",
    ],
    effects: [
      "O arquivo traz a versão do formato, a versão do banco e a do sistema — backups incompatíveis são recusados com uma mensagem clara.",
      "Restaurar SUBSTITUI todos os dados (estoque, OPs, receitas, catálogos…) em uma única transação: se algo falhar, nada muda.",
      "Usuários e senhas não fazem parte do backup: ninguém é desconectado e os acessos continuam os mesmos.",
    ],
    tip: "Baixe um backup atual antes de restaurar um antigo — assim você pode voltar atrás.",
    shots: [{ src: backup, caption: "Página de Backup: exportar e restaurar com prévia e confirmação." }],
  },
];

export const overviewShot = { src: painel, caption: "O Painel resume estoque, OPs abertas, capacidade das receitas e impacto.", icon: Gauge };
