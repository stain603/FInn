# Finn

Sistema de gestão comercial para controle de **empréstimos**, **contratos**, **cobranças** e **recebimentos**. Feito para operadores que precisam acompanhar clientes, parcelas, vencimentos e fluxo de caixa de forma simples, rápida e acessível em mobile e web.

![Expo](https://img.shields.io/badge/Expo-56-black?style=flat-square&logo=expo)
![React Native](https://img.shields.io/badge/React%20Native-0.85-61DAFB?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=flat-square&logo=supabase)
![License](https://img.shields.io/badge/license-Privado-red?style=flat-square)

---

## Índice

- [Sobre o projeto](#sobre-o-projeto)
- [Funcionalidades](#funcionalidades)
- [Stack tecnológica](#stack-tecnológica)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Arquitetura](#arquitetura)
- [Modelo de domínio](#modelo-de-domínio)
- [Banco de dados (Supabase)](#banco-de-dados-supabase)
- [Autenticação](#autenticação)
- [Telas e navegação](#telas-e-navegação)
- [Interface e experiência](#interface-e-experiência)
- [Internacionalização](#internacionalização)
- [Pré-requisitos](#pré-requisitos)
- [Instalação e execução](#instalação-e-execução)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Deploy (Vercel / PWA)](#deploy-vercel--pwa)
- [Scripts disponíveis](#scripts-disponíveis)
- [Testes](#testes)
- [Regras de negócio](#regras-de-negócio)
- [Roadmap](#roadmap)
- [Contribuindo](#contribuindo)
- [Licença](#licença)
- [Autor](#autor)

---

## Sobre o projeto

O **Finn** (legado interno: FinBolso) centraliza a operação comercial de negócios com cobranças recorrentes: empréstimos com parcelas, controle de inadimplência, registro de pagamentos e visão consolidada da carteira.

A proposta é ser **direto ao ponto**: cadastrar contrato, acompanhar vencimentos, registrar pagamento e enxergar o resultado financeiro sem complexidade desnecessária.

O sistema funciona como:

| Canal | Detalhe |
|-------|---------|
| **Mobile** | Android / iOS via Expo |
| **Web / PWA** | Export estático, instalável no navegador |
| **Cloud** | Supabase (Auth + PostgreSQL + RLS) |
| **Deploy** | Vercel (`vercel.json` incluso) |

> **Nota:** o workspace local pode se chamar `finbolso`; o app e o pacote npm são **`finn`**. Chaves legadas do AsyncStorage ainda usam o prefixo `@finbolso_*`.

---

## Funcionalidades

### Autenticação e perfil

- Cadastro com e-mail e senha (Supabase Auth)
- Login com sessão persistente
- Confirmação de e-mail (quando habilitada no projeto Supabase)
- Alteração de nome e senha
- Logout seguro
- Perfil com estatísticas da operação
- Gate de autenticação nas rotas (redireciona conforme sessão)

### Gestão de clientes e contratos

- Dados pessoais do cliente: nome, telefone, endereço e observações
- Persistência separada em **customers** (pessoa) + **contracts** (financeiro)
- View composta `Client` na UI (`id` = id do contrato) para compatibilidade com as telas
- Criação de contratos com:
  - Valor emprestado
  - Valor total a receber
  - Valor da parcela
  - Parcelas já pagas (útil em contratos importados/migrados)
  - Frequência: **Diário**, **Semanal**, **Mensal** ou **Anual**
- Edição completa do contrato
- Edição manual da próxima data de vencimento
- **Renovação de contrato quitado** (`renewContract`) — novo ciclo a partir de um contrato liquidado
- Exclusão de contratos (cascade de cobranças e pagamentos)
- Busca por nome, telefone ou observação
- Filtros por status: Todos, Ativo, Atrasado, Quitado

### Controle financeiro

- Cálculo automático de:
  - Lucro esperado
  - Parcelas totais, pagas e restantes
  - Valor recebido
  - Saldo devedor (`total − pagamentos`)
  - Próximo vencimento
  - Status do contrato (`ativo`, `pendente`, `atrasado`, `quitado`, `cancelado`)
- Registro de pagamentos sem bloqueio por data, enquanto houver saldo ou parcelas pendentes
- Pagamentos em lote (`registerClientPayments`)
- Desfazer pagamento (`undoPayment`) com atualização da carteira e indicadores
- Avanço automático do vencimento conforme a periodicidade após cada pagamento
- Validações de integridade financeira (total ≥ emprestado, parcelas coerentes, etc.)

### Cobranças

- Geração automática de cobranças pendentes com base no próximo vencimento
- Dashboard com filtros: Hoje, Amanhã, Atrasadas, Esta semana
- Contador de cobranças pendentes e vencidas
- Destaque visual para inadimplência
- Marcação rápida como pago
- Status de cobrança: `pendente` | `pago` | `cancelado` | `em_transito`
- Integração com WhatsApp para lembretes (mensagem pré-preenchida)

### Pagamentos

- Histórico global agrupado por mês
- Histórico individual por cliente/contrato
- Totais: hoje, mês atual e últimos 30 dias
- Resumo financeiro expandido nos modais de detalhes
- Ação de desfazer pagamento com confirmação

### Dashboard

- Bento grid com carteira, capital, a receber, clientes e adimplência
- Listas operacionais:
  - Clientes atrasados
  - Cobranças de hoje
  - Pagamentos de hoje
  - Cobranças da semana
  - Contratos concluídos
- Indicadores de tendência e taxa de adimplência
- Refresh manual dos dados

### Produtividade

- Copiar telefone e endereço
- Abrir WhatsApp com mensagem pré-preenchida
- Ações rápidas nos cards de contrato
- Feedback visual e háptico após salvar ou registrar pagamento
- Estados vazios e loaders consistentes
- Diálogos de confirmação para ações destrutivas

### Backup e migração

- Exportação de dados via clipboard (JSON)
- Restauração manual de backup
- Limpeza total dos dados do usuário
- Migração automática AsyncStorage → Supabase no primeiro login (flag `@finbolso_data_migrated_v2`)
- Migração da tabela legada `clients` → `customers` + `contracts`

### Internacionalização

- Português (padrão)
- Inglês
- Espanhol
- Preferência persistida em AsyncStorage (`@finbolso_language`)

---

## Stack tecnológica

| Camada | Tecnologia |
|--------|------------|
| Framework | Expo **~56.0.12** + React Native **0.85.3** |
| UI runtime | React **19.2.3** + react-native-web |
| Linguagem | TypeScript **~6.0.3** (strict) |
| Roteamento | Expo Router **~56.2.11** |
| Backend / Auth | Supabase (`@supabase/supabase-js`) — Auth + PostgreSQL + RLS |
| Estado global | React Context (`Auth`, `App`, `Language`) |
| Animações / UI | Reanimated, Gesture Handler, Expo Blur, Linear Gradient, SVG, Skia |
| Persistência local | AsyncStorage (idioma + migração legada) |
| Estilo | React Native `StyleSheet` (sem Tailwind / NativeWind) |
| Deploy Web | Vercel + `expo export --platform web` |
| Testes | `ts-node` (suíte de métricas financeiras) |

---

## Estrutura do repositório

```
finn/
├── android/                 # Projeto nativo Android (Expo)
├── assets/                  # Ícones, splash, favicon
├── public/                  # PWA (manifest, favicons)
├── dist/                    # Build web gerado (não versionar lógica)
├── supabase/
│   ├── schema.sql           # Schema completo (profiles, customers, contracts, …)
│   └── migrations/          # Migrações pontuais (ex.: RLS de charges)
├── tests/
│   ├── dashboardMetrics.test.ts
│   └── README.md            # Documentação da suíte de testes
├── src/
│   ├── app/                 # Telas (Expo Router file-based)
│   ├── components/          # UI (base, cards, modais, organisms)
│   ├── contexts/            # AuthContext, AppContext, LanguageContext
│   ├── hooks/               # Ex.: useCurrencyInput
│   ├── i18n/                # Traduções PT / EN / ES
│   ├── models/              # Adapters (Client ↔ Customer + Contract)
│   ├── queries/             # Wrappers de consulta / persistência
│   ├── repositories/        # Acesso Supabase (CRUD + validadores)
│   ├── services/            # supabase, storage, financialMetrics, contractService
│   ├── types/               # Modelos TypeScript
│   └── utils/               # Telefone, clipboard, auth errors, SSR storage
├── .env.example
├── app.json                 # Configuração Expo
├── vercel.json              # Deploy web
├── package.json
└── README.md
```

### Alias de imports

O TypeScript usa o path alias `@/*` → `./src/*`.

---

## Arquitetura

### Camadas

```
UI (app/* + components)
        │
        ▼
LanguageContext  │  AuthContext  │  AppContext
        │
        ▼
services/  (financialMetrics, contractService, storageService)
        │
        ▼
repositories/ + queries/ + models/
        │
        ▼
supabase-js  →  PostgreSQL (RLS por auth.uid())
        │
        ▼
AsyncStorage  (somente idioma + flags de migração)
```

### Fluxo de dados (resumo)

1. **AuthContext** gerencia sessão Supabase (`getSession`, `onAuthStateChange`) e mapeia `profiles` → `User`.
2. Ao autenticar, **AppContext** executa `migrateLocalDataIfNeeded`, carrega customers / contracts / charges / payments, calcula métricas e gera cobranças faltantes.
3. A UI continua trabalhando com a view **`Client`** (pessoa + contrato); a persistência real usa **`customers` + `contracts`** via adapters.
4. **financialMetrics** concentra regras de status, vencimentos, listas do dashboard e aplicação/reversão de pagamento.
5. **storageService** + repositórios fazem o CRUD e o mapeamento `snake_case` ↔ `camelCase`.

Não há backend próprio (Express/Next API). Toda a API é o cliente Supabase no app.

---

## Modelo de domínio

| Entidade | Descrição |
|----------|-----------|
| `User` / `profiles` | Operador autenticado (`id` = `auth.users.id`) |
| `Customer` | Pessoa: nome, telefone, endereço, observação |
| `Contract` | Contrato financeiro vinculado a um `customer_id` |
| `Client` | **View composta** (UI): customer + contract; `id` = id do contrato |
| `Charge` | Cobrança (pendente/paga/cancelada/em trânsito); `clienteId` = id do contrato |
| `Payment` | Pagamento efetivado vinculado a charge/contrato |
| `PaymentHistoryEntry` | Entrada de histórico no contrato |
| `FinancialMetrics` | Agregados da carteira (dashboard) |
| `DashboardData` | Listas operacionais do dashboard |

### Status de contrato

`ativo` · `pendente` · `atrasado` · `quitado` · `cancelado`

### Frequências

`Diário` · `Semanal` · `Mensal` · `Anual`

### Status de cobrança

`pendente` · `pago` · `cancelado` · `em_transito`

> O domínio **não** é finanças pessoais (orçamentos/categorias/contas). É uma **carteira de empréstimos comerciais** com parcelas e cobranças.

---

## Banco de dados (Supabase)

Schema principal em [`supabase/schema.sql`](./supabase/schema.sql).

### Tabelas

| Tabela | Papel |
|--------|--------|
| `profiles` | Perfil do operador (criado por trigger no signup) |
| `customers` | Dados pessoais do cliente |
| `contracts` | Dados financeiros do empréstimo (`customer_id`) |
| `clients` | **Legado** — compatibilidade; migrar para customers + contracts |
| `charges` | Cobranças (referência ao contrato) |
| `payments` | Pagamentos registrados |

### Recursos incluídos no schema

- Extensão `pgcrypto`
- Trigger `set_updated_at` em tabelas principais
- Trigger `handle_new_user` — cria `profiles` ao inserir em `auth.users`
- **Row Level Security (RLS)** por `user_id` / `auth.uid()`
- Índices por usuário, status e vencimento
- Cascade deletes entre entidades relacionadas
- Grants para `authenticated` e `service_role`

### Migrações

| Arquivo | Objetivo |
|---------|----------|
| `supabase/migrations/20260712_fix_charges_rls.sql` | Ajuste de políticas RLS de `charges` para o modelo customers + contracts |

Após criar o projeto no Supabase, execute o `schema.sql` no SQL Editor e aplique as migrações pendentes.

---

## Autenticação

Implementação em `src/contexts/AuthContext.tsx` + `src/services/supabase.ts`.

| Operação | API |
|----------|-----|
| Login | `supabase.auth.signInWithPassword` |
| Cadastro | `supabase.auth.signUp` (metadata `nome`) |
| Logout | `supabase.auth.signOut` |
| Alterar senha | `supabase.auth.updateUser({ password })` |
| Alterar nome | update em `profiles` + metadata |
| Sessão | `getSession` + `onAuthStateChange`; `persistSession: true` |

- Senha mínima na UI: **6 caracteres**
- Mensagens de erro mapeadas em português (`utils/authErrors.ts`)
- Storage SSR-safe para web (`utils/ssrStorage.ts`)
- Usuário autenticado → `/(first)`; não autenticado → `/`

---

## Telas e navegação

Roteamento file-based com Expo Router (`src/app/`).

| Rota | Arquivo | Função |
|------|---------|--------|
| `/` | `index.tsx` | Login / cadastro |
| `/(first)` | `(first)/index.tsx` | Home / Dashboard |
| `/(second)` | `(second)/index.tsx` | Clientes / contratos |
| `/(third)` | `(third)/index.tsx` | Perfil, config, backup, idioma |

Tabs: **Home**, **Clientes**, **Perfil** (barra oculta na tela de login).

Deep link scheme: `finn` · Pacote Android: `com.anonymous.finn`.

---

## Interface e experiência

- Tema escuro dominante (`#0B1220`, `#040814`, `#09090B`, etc.)
- Acentos em verde (`#22C55E` / `#10B981`), vermelho de alerta e tons auxiliares nos cards
- Componentes base: `GlassSurface`, `ConfirmDialog`, `FeedbackBanner`, `LoadingView`, `OTPInput`, `StackAwareTabBar`
- Dashboard em bento (`LoanedeCard`, `ReceivableCard`, `ClientCard`)
- Modais de pagamento, histórico e marcação de pagamento
- Gradientes, blur e haptics para feedback
- PWA: `public/manifest.json` (standalone, theme `#0B1220`)

Estilos via `StyleSheet.create` por arquivo — sem design tokens centralizados formais.

---

## Internacionalização

Arquivos em `src/i18n/` + `LanguageContext`.

| Código | Idioma |
|--------|--------|
| `portuguese` | Português (padrão) |
| `english` | Inglês |
| `spanish` | Espanhol |

A preferência fica em AsyncStorage sob a chave `@finbolso_language`.

---

## Pré-requisitos

- **Node.js 18+**
- **npm** (há `package-lock.json`)
- Conta e projeto no **Supabase**
- Expo Go (opcional, para testes mobile)
- Emulador Android / simulador iOS (opcional)

---

## Instalação e execução

### 1. Clonar o repositório

```bash
git clone https://github.com/stain603/FinN.git
cd FinN
```

> Se você estiver no workspace `finbolso`, o código do app fica em `finn/`:

```bash
cd finn
```

### 2. Instalar dependências

```bash
npm install
```

### 3. Configurar variáveis de ambiente

```bash
cp .env.example .env
```

Preencha o `.env` (veja [Variáveis de ambiente](#variáveis-de-ambiente)).

### 4. Configurar o banco

No painel Supabase → **SQL Editor**, execute:

1. Conteúdo de `supabase/schema.sql`
2. Migrações em `supabase/migrations/` (se ainda não aplicadas)

### 5. Executar localmente

```bash
# Dev server Expo (QR code / Expo Go)
npm start

# Web
npm run web

# Android (nativo)
npm run android

# iOS (nativo — macOS)
npm run ios
```

### 6. Build de produção (Web)

```bash
npm run build:web
```

Saída em `dist/`, pronta para deploy estático / Vercel.

---

## Variáveis de ambiente

Arquivo de referência: [`.env.example`](./.env.example)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `EXPO_PUBLIC_SUPABASE_URL` | Sim | URL do projeto Supabase (`https://….supabase.co`) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Sim | Chave **anon** (pública no client; RLS protege os dados) |

```env
EXPO_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon
```

**Boas práticas**

- Nunca versionar `.env` (já coberto pelo `.gitignore`)
- Em produção (Vercel), configure as mesmas variáveis no painel do projeto
- Prefira sempre `.env` / secrets de deploy — não dependa de fallbacks hardcoded no código

---

## Deploy (Vercel / PWA)

O arquivo [`vercel.json`](./vercel.json) define:

| Item | Valor |
|------|--------|
| Build Command | `npx expo export --platform web` |
| Output Directory | `dist` |
| Rewrites | SPA → `/index.html` (rotas sem extensão de arquivo) |

Variáveis obrigatórias na Vercel:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

O export web gera uma PWA instalável (`display: standalone` no `app.json` / manifest).

Não há Docker, Netlify nem CI GitHub Actions no repositório neste momento.

---

## Scripts disponíveis

| Comando | Descrição |
|---------|-----------|
| `npm start` | Inicia o Expo Dev Server |
| `npm run web` | Abre no navegador |
| `npm run android` | Build/run no Android |
| `npm run ios` | Build/run no iOS |
| `npm run build:web` | Export estático → `dist/` |
| `npm run test:metrics` | Executa testes das regras financeiras do dashboard |

Não há scripts de lint, format ou typecheck dedicados no `package.json` atual.

---

## Testes

Suíte focada nas **regras de métricas do dashboard** (in-memory, via `ts-node`):

```bash
npm run test:metrics
```

Arquivo: `tests/dashboardMetrics.test.ts`  
Documentação: [`tests/README.md`](./tests/README.md)

Cobertura típica (13 cenários): estado vazio, criação de clientes, pagamentos, atraso, quitação, exclusões, `em_transito`, listas do dashboard e edge cases (tudo quitado / tudo removido).

---

## Regras de negócio

Resumo das métricas e comportamentos centrais (implementados principalmente em `financialMetrics` e `contractService`):

| Conceito | Regra |
|----------|--------|
| **Carteira total** | Soma de `valorTotalReceber` dos contratos |
| **Capital investido** | Soma de `valorEmprestado` |
| **Valor a receber** | Soma dos saldos devedores de contratos ativos / não quitados |
| **Valor recebido** | Parcelas iniciais + pagamentos registrados no app |
| **Saldo devedor** | `valorTotalReceber − valorRecebido` |
| **Próximo vencimento** | Data oficial da próxima cobrança; avança +1 período após pagamento |
| **Quitado** | Quando saldo = 0 ou parcelas restantes = 0 |
| **Renovação** | Cria novo contrato a partir de um quitado, com novos valores/datas |
| **Desfazer pagamento** | Reverte pagamento, saldo, parcelas e métricas relacionadas |
| **Cobranças** | Geradas/sincronizadas a partir dos contratos ativos e do próximo vencimento |

Validações de contrato (ex.: total ≥ emprestado, parcela > 0) ficam em repositórios/validators (`contractFinancialValidator`).

---

## Roadmap

### Em evolução

- Notificações push de vencimento
- Exportação PDF / Excel
- Relatórios avançados por período
- Publicação nas lojas (Play Store / App Store)
- CI (lint, typecheck, testes) e remoção definitiva da tabela legada `clients`

### Concluído

- Autenticação Supabase
- Persistência em nuvem com RLS
- Modelo customers + contracts (+ migração do legado)
- Dashboard operacional (bento + listas)
- Cobranças automáticas
- Pagamentos em lote e desfazer pagamento
- Renovação de contrato quitado
- Deploy web (PWA + Vercel)
- Internacionalização (PT / EN / ES)
- Edição manual de vencimento
- Migração AsyncStorage → Supabase
- Suíte de testes de métricas financeiras

---

## Contribuindo

1. Faça um fork do projeto
2. Crie uma branch (`git checkout -b feature/minha-feature`)
3. Commit suas alterações (`git commit -m 'feat: minha feature'`)
4. Push para a branch (`git push origin feature/minha-feature`)
5. Abra um Pull Request

Sugestões de boas práticas:

- Manter regras financeiras em `services/` (não espalhar cálculo nas telas)
- Preferir `customers` + `contracts` para novas features; evitar escrever na tabela legada `clients`
- Atualizar traduções em `src/i18n/translations.ts` (PT, EN e ES) ao adicionar textos de UI
- Rodar `npm run test:metrics` após mudanças em métricas ou pagamentos

---

## Licença

Este projeto é **privado**. Todos os direitos reservados.

> Há um arquivo `LICENSE` herdado do template Expo (MIT / 650 Industries). Para o produto Finn, prevalece a política acima: uso e distribuição sob controle do autor, salvo acordo explícito em contrário.

---

## Autor

**Pablo Dias**  
Desenvolvedor de Software — Full-stack, Mobile e Produtos Digitais

- GitHub: [github.com/stain603](https://github.com/stain603)
- Repositório: [github.com/stain603/FinN](https://github.com/stain603/FinN)
- LinkedIn: [linkedin.com/in/devpablodias](https://www.linkedin.com/in/devpablodias)

---

Desenvolvido para resolver necessidades reais de gestão comercial com simplicidade, eficiência e escalabilidade.
