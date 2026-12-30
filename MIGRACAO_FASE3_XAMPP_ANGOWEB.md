# Cacuaco Digital — Guia da Fase 3 (PHP + MySQL, XAMPP e AngoWeb)

## 1. Mapeamento oficial (React → `/api/v1/` → MySQL v2)

| Módulo | Serviço React | Endpoints PHP (`/api/v1/`) | Tabela(s) MySQL v2 | Estado |
|---|---|---|---|---|
| Autenticação & Utilizadores | `apiConfig.ts`, `AdminUtilizadores.tsx` | `auth/{login,logout,me,listar,criar,editar,eliminar,alterar_senha}.php` | `utilizadores`, `utilizador_sessoes`, `perfis_acesso`, `perfil_permissoes` | Migrado (aguarda validação real MySQL) |
| Instituições & Direções | `apiConfig.ts`, `apiData.ts`, `AdminInstituicoes.tsx` | `instituicoes/{listar,criar,editar,eliminar,atribuir_coordenador}.php`, `direcoes/listar.php` | `instituicoes`, `direcoes`, `departamentos`, `categorias_instituicao`, `distritos`, `bairros`, `instituicao_detalhes_educacao`, `instituicao_detalhes_saude`, `instituicao_coordenador_ativo` | Migrado (aguarda validação real MySQL) |
| Membros do Governo | `apiConfig.ts`, `Administration.tsx` | `membros/{listar,salvar,eliminar}.php` | `membros_governo` | Migrado |
| Notícias | `apiConfig.ts`, `apiData.ts` | `noticias/{listar,criar,editar,eliminar}.php` | `noticias` | Migrado |
| Eventos | `apiConfig.ts`, `apiData.ts` | `eventos/{listar,criar,editar,eliminar}.php` | `eventos` | Migrado |
| Protocolos & Atendimento | `apiConfig.ts`, `apiData.ts`, `AdminAtendenteBalcao.tsx` | `protocolos/{listar,detalhe,criar,editar,reencaminhar,eliminar}.php` | `protocolos`, `protocolo_historico`, `protocolo_convocatorias` | Migrado |
| Comunicados / SMS Internas | `apiConfig.ts`, `AdminComunicacoesSMS.tsx` | `comunicados/{listar,criar,marcar_lido,eliminar}.php` | `comunicados`, `comunicado_destinatarios` | Migrado |
| Cadastramentos Comerciais | `apiConfig.ts` | `cadastramentos/{listar,criar,editar,eliminar}.php` | `cadastramentos_comerciais` | Migrado |
| Transportes e Mobilidade | `apiConfig.ts` | `transportes/{listar,criar,editar,eliminar}.php` | `pedidos_transporte` | Migrado |
| Agendamentos | `apiConfig.ts` | `agendamentos/{listar,criar,editar,eliminar}.php` | `agendamentos` | Migrado |
| Documentos e Anexos | `apiConfig.ts`, `imageOptimizer.ts` | `documentos/{listar,upload,download,eliminar}.php` | `documentos`, `documento_vinculos` | Migrado (binários em disco + metadados MySQL) |
| Galeria Municipal | `apiConfig.ts` | `galeria/{listar,criar,editar,eliminar}.php` | `galeria_itens` | Migrado |
| Carrossel & FAQs | `apiConfig.ts`, `AdminHeroSlider.tsx` | `carrossel/{listar,salvar,eliminar}.php`, `faqs/{listar,salvar,eliminar}.php` | `carrossel_slides`, `faqs` | Migrado |
| Programas Setoriais | `apiConfig.ts` (`api*Programa*Php`) | `programas/{listar,salvar,eliminar}.php` | `programas_setoriais` | Backend e cliente PHP prontos; UI setorial ainda lê `localStorage` |
| Operações (Fiscalização, Agricultura, Ação Social, Obras, Energia, Ambiente) | `apiConfig.ts` (`api*Operacao*Php`) | `operacoes/{listar,salvar,eliminar}.php` | `acoes_operacoes_setoriais` | Backend e cliente PHP prontos; UI setorial ainda lê `localStorage` |
| Avisos Setoriais | `apiConfig.ts` (`api*Aviso*Php`) | `avisos/{listar,salvar,eliminar}.php` | `avisos_setoriais` | Backend e cliente PHP prontos |
| Conselhos Municipais (CMAC, CACC, CMPC) | `apiConfig.ts` (`api*Conselho*Php`) | `conselhos/{listar,salvar,eliminar}.php` | `conselhos_municipais`, `conselhos_ocorrencias` | Backend e cliente PHP prontos; UI ainda lê `conselhosOcorrenciasData.ts` |
| Indicadores & Links Digitais | `apiConfig.ts` (`api*Indicador*Php`, `api*LinkServico*Php`) | `indicadores/{listar,salvar}.php`, `links_servicos/{listar,salvar}.php` | `indicadores_municipais`, `links_servicos_digitais` | Backend e cliente PHP prontos |
| Estatísticas, Notificações & Auditoria | `apiConfig.ts`, `apiData.ts` | `estatisticas.php`, `notificacoes/{listar,marcar_lida}.php`, `auditoria/listar.php` | `notificacoes`, `auditoria_logs` | Migrado |
| Configurações do Sistema | `apiConfig.ts`, `municipalStore.ts` | `configuracoes/{listar,salvar}.php` | `configuracoes_sistema` | Migrado |

## 2. Exportação e importação segura de dados (Firestore → MySQL v2)

Nenhuma coleção do Firebase é alterada ou eliminada.

1. Exporte as coleções do Firestore para um ficheiro JSON (ex.: `storage/migracao/firestore_export.json`) com estrutura:
   ```json
   {
     "collections": {
       "noticias": [],
       "eventos": [],
       "instituicoes": [],
       "protocolos": [],
       "usuarios": [],
       "cadastramentos_comerciais": []
     }
   }
   ```
2. Faça **backup completo** do MySQL antes da importação.
3. Execute a simulação (*dry-run*, não grava nada):
   ```bash
   php api/v1/migracao/importar_firestore_cli.php --file=storage/migracao/firestore_export.json
   ```
4. Execute a importação real (idempotente via `codigo_legado` — pode ser retomada sem duplicar registos):
   ```bash
   php api/v1/migracao/importar_firestore_cli.php --file=storage/migracao/firestore_export.json --apply --report=storage/migracao/relatorio.json
   ```
5. Reconcilie contagens entre origem e MySQL:
   ```bash
   php api/v1/migracao/reconciliar_cli.php --file=storage/migracao/firestore_export.json
   ```
6. **Contas de utilizador**: por segurança, senhas antigas nunca são importadas em texto simples; provisione o primeiro administrador com `php api/v1/setup_admin_cli.php` e redefina as restantes contas com `password_hash()`.

## 3. Ficheiros legados candidatos a arquivo/remoção (APÓS validação completa no MySQL real)

Não apague antes de validar todos os fluxos em staging/produção:
- `src/firebase/config.ts` e `src/services/firestoreService.ts`
- `firebase-applet-config.json`, `firestore.rules`
- Dependência `firebase` em `package.json`
- Fallbacks `fsSubscrever*` / `fsSalvar*` em `src/data/municipalStore.ts`, `src/services/apiConfig.ts`, `src/services/apiData.ts`, `src/components/AdminHeroSlider.tsx`, `src/components/admin/AdminAtendenteBalcao.tsx`, `src/components/admin/AdminComunicacoesSMS.tsx`, `src/components/admin/AdminInstituicoes.tsx`, `src/components/admin/AdminUtilizadores.tsx` e `src/pages/Administration.tsx`

## 4. Instalação no XAMPP e AngoWeb

1. **Base de dados**: importe por ordem `sql/v2/01_criar_configurar_bd.sql` até `sql/v2/09_sementes_catalogos_cacuaco.sql` (e `10_tabela_teste_isolada.sql` em staging).
2. **Configuração PHP**: copie `api/v1/config.local.php.example` para `api/v1/config.local.php` e preencha credenciais MySQL, `APP_ENV`, `CORS_ALLOWED_ORIGINS` e diretórios de upload fora da pasta pública se o alojamento permitir.
3. **Primeiro administrador**: execute `php api/v1/setup_admin_cli.php` no servidor.
4. **Build de produção (sem Node.js no servidor)**:
   - Copie `.env.production.example` para `.env.production` (com `VITE_DATA_BACKEND=php` e `VITE_API_BASE_URL=/api/v1`).
   - Execute `npm run build` localmente.
   - Envie o conteúdo de `dist/`, a pasta `api/v1/` e o `.htaccess` para a raiz (`public_html/`) ou subpasta (`htdocs/cacuaco_digital_php_mysql/`).
5. **Validação obrigatória**: aceda a `/api/v1/diagnostico_ambiente.php` (apenas local/dev ou autenticado), valide `mod_rewrite`, permissões de escrita em `uploads/`, HTTPS em produção, login/CSRF e uploads.
