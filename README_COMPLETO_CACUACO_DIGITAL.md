# Cacuaco Digital — Documentação Completa (Arquitetura Oficial PHP + MySQL)

## 1. Arquitetura Oficial e Definitiva

A arquitetura oficial e exclusiva do **Cacuaco Digital** é:

- **Frontend:** React 19 + TypeScript + Vite (`HashRouter` + Tailwind CSS).
- **Backend:** PHP 8.1+ com API REST oficial em `/api/v1/`.
- **Base de dados:** MySQL / MariaDB (`sql/v2/`, 10 ficheiros numerados, 49 tabelas incluindo isolamento de testes).
- **Servidor Web:** Apache (compatível com XAMPP local em `http://localhost/cacuaco_digital_php_mysql/` e alojamento tradicional AngoWeb).
- **Armazenamento de ficheiros:** disco no servidor PHP (`/uploads/` + endpoint seguro `/api/v1/documentos/download.php`), com metadados no MySQL.
- **Sessão do utilizador:** token e estado mínimo em `sessionStorage`, validados diretamente no servidor via `/api/v1/auth/me.php`.

> **Nota de encerramento:** O Firebase/Firestore, a persistência de dados de negócio em `localStorage`/IndexedDB, credenciais demonstrativas em código (`INITIAL_USERS`) e fallbacks Base64 foram **definitivamente removidos** do código-fonte e das dependências (`package.json`). Nenhuma alteração foi efetuada sobre projetos remotos do Firebase.

## 2. Estrutura Principal do Repositório

- `src/` — Aplicação React + TypeScript (portal público e painel administrativo com RBAC).
  - `src/services/phpApiClient.ts` — Cliente HTTP PHP exclusivo com CSRF, cookies/Bearer e resolução de subpasta.
  - `src/services/apiConfig.ts` — Operações REST `/api/v1/*` (incluindo `auth/me.php`, `auth/perfil.php`, configurações do portal e módulos setoriais).
  - `src/services/phpContracts.ts` — Contratos e mapeadores tipados entre MySQL e UI.
  - `src/utils/session.ts` — Gestão de sessão estritamente em `sessionStorage`.
  - `src/utils/imageOptimizer.ts` — Otimização e upload direto para `/api/v1/documentos/upload.php`.
- `api/v1/` — Única superfície REST PHP ativa (endpoints v0 legados fora de `api/v1/` foram removidos).
  - `config.php` e `config.local.php.example` — Configuração da ligação PDO (`DB_NAME='cacuaco_digital'`, `DB_USER='root'` no exemplo XAMPP).
  - `auth/` — `login.php`, `logout.php`, `me.php`, `perfil.php`, `editar.php`, `listar.php`, `criar.php`, `alterar_senha.php`, `eliminar.php`.
  - `documentos/` — Upload e download controlado com validação de tipo/tamanho.
  - `configuracoes/`, `membros/`, `carrossel/`, `noticias/`, `eventos/`, `galeria/`, `faqs/`, `instituicoes/`, `protocolos/`, `comunicados/`, `cadastramentos/`, `transportes/`, `programas/`, `operacoes/`, `avisos/`, `conselhos/`, `indicadores/`, `links_servicos/`, `auditoria/`, `aprovacoes/`, `notificacoes/`, `estatisticas.php`, `health.php`, `diagnostico_ambiente.php`, `setup_admin_cli.php`.
- `sql/v2/` — Esquema definitivo MySQL/MariaDB (`01_criar_configurar_bd.sql` até `10_tabela_teste_isolada.sql`).
- `public/` — Apenas os 7 ativos públicos referenciados (`IMG-20260703-WA0032.webp`, `apple-touch-icon.png`, `assets/aistudio/image_768eb6df.png`, `favicon-192.png`, `favicon-32x32.png`, `favicon.ico`, `favicon.svg`), `.htaccess` e `uploads/`.

## 3. Instalação no XAMPP Local

1. Copiar/compilar o projeto em `C:\xampp\htdocs\cacuaco_digital_php_mysql\`.
2. Executar `npm install` e `npm run build` (publicar o conteúdo de `dist/` mantendo `api/v1/` e `public/uploads/`).
3. Criar a base de dados `cacuaco_digital` no phpMyAdmin e importar **por ordem** os ficheiros `sql/v2/01_...sql` até `10_...sql`.
4. Copiar `api/v1/config.local.php.example` para `api/v1/config.local.php` e ajustar credenciais PDO locais.
5. Criar o primeiro administrador real via CLI:
   ```bash
   php api/v1/setup_admin_cli.php
   ```
6. Verificar variáveis de ambiente (`.env.production`):
   - `VITE_DATA_BACKEND=php`
   - `VITE_API_BASE_URL=/api/v1`
7. Aceder ao diagnóstico local e ao portal:
   - `http://localhost/cacuaco_digital_php_mysql/api/v1/diagnostico_ambiente.php`
   - `http://localhost/cacuaco_digital_php_mysql/api/v1/health.php`
   - `http://localhost/cacuaco_digital_php_mysql/`
   - Secretaria-Geral: `/#/administracao?tab=secretaria` (inclui link oficial SIGAFP: `https://sigafp.itttic.ao/`).

## 4. Verificações e Testes

- Testes de contratos TypeScript: `npx --yes tsx --test src/services/__tests__/phpContracts.test.ts`
- Validação de tipos e build: `npm run lint` e `npm run build`
- Nota: Os testes funcionais contra Apache/PHP/MySQL no XAMPP **devem ser executados localmente no ambiente XAMPP** após importação de `sql/v2/` e criação do administrador real via CLI.

## 5. Estrutura das Abas e Permissões por Nível de Acesso (RBAC)

A navegação lateral e o conteúdo do **Painel Principal** (`/#/admin`) adaptam-se automaticamente ao perfil autenticado via `/api/v1/auth/me.php`.

> **Nota de mapeamento Frontend ↔ MySQL:** no banco de dados (`perfis_acesso`), o perfil de suporte técnico chama-se `admin_tecnico`; no frontend React é normalizado automaticamente para `admin_auxiliar` (e reconvertido para `admin_tecnico` ao enviar pedidos para `api/v1/auth/criar.php` e `editar.php`).

### Resumo Rápido das Abas por Nível

| Perfil (Frontend) | Perfil (MySQL) | Âmbito | Abas do Menu Lateral |
| :--- | :--- | :--- | :--- |
| `admin_geral` | `admin_geral` | Município | **Painel Principal**, **Direções Municipais**, **Documentos & Protocolos** |
| `admin_auxiliar` | `admin_tecnico` | Município | **Painel Principal**, **Documentos & Protocolos**, **Utilizadores & Permissões** |
| `secretaria_geral` | `secretaria_geral` | Município | **Painel Principal**, **Documentos & Atendimento** |
| `admin_plataforma` | `admin_plataforma` | Município | **Painel Principal**, **Imprensa & Comunicação**, **Envio Direto**, **Configurações do Site** |
| `gestor_direcao` | `gestor_direcao` | Direção única | **Painel Principal**, **Documentos & Protocolos** |
| `coordenador_instituicao` | `coordenador_instituicao` | Instituição única | **Painel Principal**, **Documentos & Protocolos**, **Minha Instituição** |

### Detalhe de Cada Nível

#### 1. `admin_geral` — Administrador Geral (Visão Executiva)
- **Painel Principal:** resumo executivo global do município (`AdminExecutiveOverview`) com acompanhamento das Direções, diretores, indicadores consolidados e estado geral.
- **Direções Municipais:** painel executivo das Direções Municipais e unidades tuteladas (`AdminDirecoesExecutivas`) em modo de consulta.
- **Documentos & Protocolos:** acompanhamento de processos, requerimentos e protocolos municipais.
- **Pode:** visão global de consulta em todo o município e auditoria (no backend PHP, possui acesso administrativo total para contingência).
- **Não pode (na UI operacional):** editar cadastros internos de direções/instituições, alterar configurações do site ou publicar notícias.

#### 2. `admin_auxiliar` / `admin_tecnico` — Admin Auxiliar (Gestão Técnica de Contas)
- **Painel Principal:** KPIs de contas (`Utilizadores`, `Contas Pendentes`, `Mensagens Técnicas`, `Ações Técnicas`) + tabela direta de **Gestão de Utilizadores & Segurança** (`AdminUtilizadores`) com botão **Criar Utilizador**.
- **Documentos & Protocolos:** receção, consulta e despacho dos pedidos de criação, retificação ou bloqueio de contas enviados pelas outras áreas.
- **Utilizadores & Permissões:** atalho direto para listar, criar, editar, retificar palavras-passe/permissões, ativar, desativar ou eliminar contas.
- **Pode:** criar, editar, ativar, desativar e eliminar contas operacionais (`secretaria_geral`, `admin_plataforma`, `gestor_direcao`, `coordenador_instituicao`) e gerir os protocolos/pedidos de cadastro.
- **Não pode:** criar, editar, desativar ou eliminar **Direções** e **Instituições** (apenas consulta via backend se necessário); criar/editar/eliminar `admin_geral`; publicar notícias ou alterar configurações globais do site.

#### 3. `secretaria_geral` — Secretaria Geral / Atendimento ao Munícipe
- **Painel Principal:** indicadores de protocolos recebidos, em andamento, pendentes e concluídos.
- **Documentos & Atendimento:** balcão único (`AdminAtendenteBalcao`) para receção, triagem, encaminhamento às Direções e despacho oficial de requerimentos, protocolos e documentos.
- **Pode:** receber, criar, editar e despachar protocolos, comunicações e documentos; consultar instituições e direções.
- **Não pode:** publicar notícias no portal, gerir utilizadores ou alterar cadastros estruturais de instituições.

#### 4. `admin_plataforma` — Administrador da Plataforma Digital (Comunicação & Portal)
- **Painel Principal:** indicadores editoriais (notícias publicadas, eventos na agenda, álbuns fotográficos e FAQs).
- **Imprensa & Comunicação** (com sub-abas):
  - **Notícias & Comunicados**
  - **Agenda de Eventos**
  - **Galeria Fotográfica**
  - **Carrossel do Início**
  - **Perguntas Frequentes (FAQ)**
- **Envio Direto:** receção de propostas de pauta e pedidos de publicação.
- **Configurações do Site:** contactos, rodapé, sede e dados públicos da página institucional.
- **Pode:** criar, editar, aprovar e publicar conteúdos públicos do portal e gerir configurações do site.
- **Não pode:** gerir contas de utilizadores ou alterar despachos internos e cadastros estruturais das Direções.

#### 5. `gestor_direcao` — Gestor de Direção (Diretor Municipal)
- **Menu lateral enxuto:** apenas **Painel Principal** e **Documentos & Protocolos** (sem o menu `Órgãos Municipais` nem `Utilizadores`).
- **Painel Principal:** abre diretamente no catálogo organizado das instituições da **sua própria Direção** com botão para registar novas unidades:
  - **Educação:** **Gestão da Rede Escolar e Institutos** (`AdminEscolas`) com botão **+ Registar Nova Escola**.
  - **Saúde:** **Catálogo Geográfico de Hospitais e Unidades Clínicas** (`HealthExplorer`) com botão **Registar Nova Unidade de Saúde**.
  - **Outras Direções** (Transportes, Promoção Económica, Fiscalização, Agricultura, Ação Social, Cultura, Energia, Infraestruturas, etc.): explorador setorial padronizado (`DirecaoExplorerPadrao`) + separador **Gestão Setorial** quando aplicável.
  - Inclui o separador interno **Protocolos & Licenciamento** para os processos da própria Direção.
- **Documentos & Protocolos:** comunicações, ofícios e protocolos da Direção.
- **Pode:** **cadastrar**, editar, **desativar/reativar** e **eliminar** exclusivamente as instituições sob tutela da sua Direção.
- **Não pode:** aceder ou alterar instituições de outras Direções, criar utilizadores ou publicar notícias diretamente no portal.

#### 6. `coordenador_instituicao` — Coordenador de Instituição
- **Painel Principal:** visão direta da **única** instituição que lhe está atribuída (escola, unidade de saúde ou outra unidade setorial).
- **Documentos & Protocolos:** envio e receção de comunicações e relatórios com a respetiva Direção Municipal.
- **Minha Instituição:** acesso rápido aos dados da própria unidade atribuída.
- **Pode:** editar informações gerais, fotografias, contactos, horários, estatísticas e documentos PDF da sua única instituição.
- **Não pode:** cadastrar novas instituições, desativar ou eliminar a própria instituição (competência exclusiva do `gestor_direcao`), nem aceder a outras instituições ou Direções.

> **Alinhamento no MySQL:** ao aplicar ou atualizar `sql/v2/08_dados_iniciais_indispensaveis.sql` numa base de dados já existente, limpe antes as linhas antigas de `admin_tecnico` e `coordenador_instituicao` em `perfil_permissoes` para que não restem permissões obsoletas de versões anteriores.

