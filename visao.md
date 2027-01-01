# Documento de Visão de Produto: Sistema de Gestão de Manufatura Circular (Acetato Reciclado)

## 1. Resumo Executivo

A operação consiste na fabricação de placas de acetato de celulose termocomprimido a partir de resíduos industriais (sobras quebradas de outras indústrias). Diferente da manufatura tradicional, onde a matéria-prima é comprada sob demanda e padronizada, **a manufatura circular opera sob oferta limitada e variável**.

Este sistema foi desenhado para resolver o principal gargalo desse modelo de negócio: transformar um estoque escasso, fragmentado e imprevisível em uma linha de produção ágil, escalável e orientada a lançamentos comerciais. Ele integra o chão de fábrica (beneficiamento e produção) diretamente ao setor comercial/marketing através de inteligência de estoque em tempo real.

---

## 2. Fluxo Operacional e Arquitetura do Sistema

O sistema acompanha o ciclo de vida completo do material, dividido em quatro grandes etapas:

```
[Entrada de Resíduos] ➔ [Triagem e Moagem] ➔ [Estoque: Cor × Granulometria]
                                                          │
       ┌──────────────────────────────────────────────────┴──────────────────────────────────────────────────┐
       ▼                                                                                                     ▼
[Simulador de Marketing/P&D]                                                                       [Ordem de Produção (OP)]
(Criação de coleções baseada                                                                       (Consolidação de Bases +
na disponibilidade real)                                                                           Cores de Efeito + Picking)

```

---

## 3. Módulos Principais

### Módulo 1: Beneficiamento e Estoque Inteligente

Gerencia a transformação da sucata bruta em matéria-prima utilizável e rastreável.

* **Triagem por Cor:** Registro de cores de forma totalmente configurável (permitindo adicionar novas tonalidades conforme a chegada de novos lotes de fornecedores).
* **Moagem e Peneiramento:** Controle do processo de trituração em diferentes peneiras, gerando **7 granulometrias distintas** (parâmetro configurável para suportar futuras peneiras).
* **Matriz de Estoque:** O saldo é controlado em tempo real na matriz `Cor × Granulometria` (em gramas/quilos), garantindo visibilidade exata do que está disponível para uso imediato.

### Módulo 2: Engenharia de Produto e Receitas

Padroniza a ficha técnica das placas produzidas, permitindo flexibilidade para novos formatos.

* **Parâmetros da Placa (Configuráveis):**
* Dimensão padrão atual: **230mm × 230mm**.
* Peso de matéria-prima por placa: **500g**.


* **Estrutura de Composição:** Cada receita é dividida em dois componentes:
1. **Base:** Uma pré-mistura de cores/granulometrias (ex: Cristal + Azul) que serve de fundo estrutural e é compartilhada entre diversas receitas.
2. **Cores de Efeito:** Cores e granulometrias adicionais aplicadas sobre ou junto à base para criar a estética exclusiva de cada produto.



### Módulo 3: Planejamento e Controle de Produção (PCP / Ordens de Produção)

Automatiza o cálculo de insumos e otimiza o tempo de setup na fábrica.

* **Ordens de Produção (OP) Multiproduto:** Uma única OP agrupa diversas receitas e quantidades diferentes.
* **Consolidação Automática de Bases:** Antes de iniciar a prensagem, o sistema identifica todas as receitas da OP que compartilham a mesma Base, soma o volume total necessário e gera uma **Ordem de Mistura Prévia**. Isso elimina retrabalho e garante padronização de cor em todo o lote.
* **Lista de Separação (Picking List):** Gera um roteiro exato para o operador pesar e separar: (a) os insumos para misturar a Base total; e (b) as Cores de Efeito individualizadas por receita.

### Módulo 4: Simulador em Tempo Real (Marketing e P&D)

Ferramenta estratégica para desenvolvimento de coleções, eventos e lançamentos sazonais.

* **Criação Orientada à Escassez:** O usuário monta novas receitas (escolhendo Base + Cores de Efeito e suas proporções) e o sistema consulta o estoque real instantaneamente.
* **Cálculo de Capacidade Máxima:** Informa em tempo real exatamente **quantas placas daquela nova receita podem ser produzidas** com o estoque atual, apontando qual cor/granulometria é o gargalo (fator limitante).
* **Simulação de Coleção (Reserva Virtual):** Permite simular um lançamento inteiro (ex: 5 receitas novas simultaneamente) para garantir que uma receita não consuma o estoque raro necessário para outra, antes mesmo de aprovar o lote para a fábrica.

---

## 4. Exemplo Prático de Operação (Ordem de Produção)

Para ilustrar o ganho operacional, considere uma OP de **20 placas** (500g cada = 10 kg totais) composta por duas receitas que compartilham a mesma **Base Oceano** (80% da placa = 400g):

| Receita na OP | Qtd. Placas | Base Utilizada (400g/placa) | Cores de Efeito (100g/placa) |
| --- | --- | --- | --- |
| **Placa Coral** | 10 un. | Base Oceano (4.000g) | Laranja Tam. 3 (600g) + Branco Tam. 1 (400g) |
| **Placa Abismo** | 10 un. | Base Oceano (4.000g) | Preto Tam. 5 (800g) + Dourado Tam. 2 (200g) |

**O que o sistema entrega automaticamente para a fábrica:**

1. **Etapa 1 (Preparo de Base):** Misturar **8.000g de Base Oceano** de uma única vez (ex: 5.600g Cristal + 2.400g Azul, nas granulometrias cadastradas).
2. **Etapa 2 (Separação de Efeitos):** Pesar os 4 potes de cores de efeito conforme a tabela acima.
3. **Etapa 3 (Baixa de Estoque):** Reserva imediata dos 10 kg no sistema, atualizando o Simulador de Marketing no mesmo segundo.

---

## 5. Escalabilidade e Parâmetros Configuráveis

O sistema não é engessado ao maquinário atual. Todos os parâmetros críticos de produção são configuráveis via painel administrativo, permitindo expansão sem reescrever o software:

| Parâmetro | Valor Inicial | Impacto na Escalabilidade |
| --- | --- | --- |
| **Catálogo de Cores** | Dinâmico | Permite absorver resíduos de novos fornecedores/indústrias instantaneamente. |
| **Granulometrias (Peneiras)** | 7 tamanhos | Suporta aquisição de novos moinhos e peneiras para novos efeitos visuais. |
| **Dimensões da Placa** | 230mm × 230mm | Permite lançar placas maiores/menores ao adquirir novas prensas térmicas. |
| **Peso por Placa** | 500g | Ajusta automaticamente o cálculo de consumo para diferentes espessuras. |

---

## 6. Proposta de Valor para Investidores (ROI e Diferencial)

* **Mitigação de Risco de Suprimento:** Como a matéria-prima depende de terceiros, o Simulador em Tempo Real impede que o time comercial venda ou lance coleções sem lastro físico no estoque.
* **Eficiência Operacional (Redução de Setup):** A consolidação automática de Bases por Ordem de Produção reduz drasticamente o tempo de pesagem, mistura e limpeza de equipamentos.
* **Escalabilidade da Operação:** Hoje o fundador acumula as funções de produção e marketing; o sistema documenta e automatiza a inteligência das receitas, permitindo contratar operadores e designers sem perda de qualidade ou controle.
* **Rastreabilidade ESG:** O controle exato em gramas do material reciclado que entra e sai gera dados auditáveis de impacto ambiental (quilos de plástico desviados de aterros por coleção/cliente), agregando alto valor de marca.
