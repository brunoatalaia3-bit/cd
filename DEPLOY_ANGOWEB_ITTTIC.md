# Guia de Publicação na AngoWeb — Cacuaco ITTTIC (Apache + PHP + MySQL)

Este guia descreve exatamente o que enviar, importar, configurar e testar para publicar o **Cacuaco ITTTIC** em alojamento tradicional **AngoWeb (cPanel / Apache / PHP / MySQL ou MariaDB)** — sem necessidade de Node.js ou Vite no servidor.

---

## 1. Requisitos do Servidor (AngoWeb)

- **PHP:** `8.1` ou superior (recomendado `8.2` / `8.3`)
- **Base de dados:** MySQL `5.7+` / `8.0+` ou MariaDB `10.2+` com suporte `InnoDB` e `utf8mb4`
- **Servidor Web:** Apache com `mod_rewrite`, `mod_headers`, `mod_dir`, `mod_mime` ativos
- **Extensões PHP obrigatórias:**
  - `pdo`
  - `pdo_mysql`
  - `fileinfo` (validação real de MIME type em uploads)
  - `mbstring`
  - `json`
  - `openssl`
- **Extensão recomendada (opcional):**
  - `gd` (com suporte a `WebP` / `JPEG` para geração automática de miniaturas)
- **Diretivas PHP recomendadas (`php.ini` / MultiPHP INI Editor no cPanel):**
  - `upload_max_filesize = 16M`
  - `post_max_size = 20M`
  - `memory_limit = 256M`
  - `display_errors = Off`
  - `log_errors = On`
  - `date.timezone = Africa/Luanda`

---

## 2. Ficheiros a Enviar para a AngoWeb (`public_html/` ou subdomínio)

Compile localmente o frontend com `npm run build` (gera a pasta `dist/`). **Não envie `node_modules/`, `src/`, `.git/`, nem os scripts `sql/` para a pasta pública.**

Estrutura final recomendada no servidor:

```text
public_html/                      (ou pasta raiz do subdomínio)
├── index.html                    (copiado de dist/)
├── assets/                       (copiado de dist/assets/)
├── .htaccess                     (da raiz do projeto / public/.htaccess)
├── api/
│   └── v1/
│       ├── .htaccess             (bloqueia configs, internos e scripts CLI)
│       ├── config.php
│       ├── config.local.php      (privado — NÃO versionado no Git)
│       ├── contas_iniciais.local.php  (temporário para CLI — remover após instalar)
│       ├── db.php
│       ├── auth_middleware.php
│       ├── install_contas_cli.php
│       └── ... (restantes endpoints PHP)
├── uploads/
│   └── .htaccess                 (bloqueia execução PHP/scripts)
├── storage/
│   ├── .htaccess                 (bloqueia todo acesso HTTP)
│   └── private/
│       └── .htaccess             (bloqueia todo acesso HTTP)
```

### Pacote único de entrega

**`CACUACO_ITTTIC_ANGOWEB_FINAL.zip`** — contém o frontend compilado (`index.html`, `assets/`, imagens e favicons), toda a API PHP (`api/v1/` incluindo os 4 endpoints setoriais corrigidos), `api/v1/config.local.php` (configuração atual da AngoWeb), `uploads/.htaccess`, `storage/.htaccess`, `storage/private/.htaccess`, o `.htaccess` da raiz e este guia.

> **Aviso de confidencialidade:** como este ZIP único inclui `api/v1/config.local.php`, **não o publique em repositórios Git nem o partilhe publicamente**. Guarde-o apenas em local seguro.

### Instrução de publicação na AngoWeb

- **Instalação ou atualização completa:** envie **`CACUACO_ITTTIC_ANGOWEB_FINAL.zip`** para a pasta pública do domínio/subdomínio (`public_html/` ou raiz do subdomínio) e extraia diretamente lá.
- **Preservar numa atualização de servidor já ativo:** se já tiver ficheiros enviados em `uploads/` ou `storage/private/`, mantenha essas subpastas intactas (o ZIP inclui apenas os ficheiros `.htaccess` e `.gitkeep`). **Não volte a executar** `install_contas_cli.php` nem scripts SQL completos na base `ittticao_cacuaco` (as 17 contas administrativas e os 2 coordenadores pendentes já existem).
- **Validação pós-extração:** abra `/api/v1/health.php` (HTTP 200 JSON), confirme HTTP 403 em `/api/v1/config.local.php` e `/storage/private/`, e confirme que o painel administrativo carrega sem erros no browser (F12).

> **Dica de segurança extra:** se a AngoWeb permitir, pode colocar `storage/private/` fora de `public_html/` e ajustar `'UPLOAD_PRIVATE_DIR'` em `api/v1/config.local.php`.

---

## 3. Permissões Recomendadas no Servidor

- Pastas normais: `0755`
- Ficheiros PHP/HTML/CSS/JS: `0644`
- Ficheiro privado `api/v1/config.local.php`: `0600` (ou `0640` se o grupo do Apache precisar de ler)
- Pastas graváveis de upload (`uploads/` e `storage/private/`): `0755` (ou `0750` quando suportado pelo suPHP/PHP-FPM da AngoWeb)

---

## 4. Configuração da Base de Dados MySQL

1. No **cPanel da AngoWeb → Bancos de Dados MySQL**:
   - Confirme que existe a base `ittticao_cacuaco` e o utilizador `ittticao_cacuaco` associado com **Todos os privilégios**.
   - Confirme o **hostname MySQL** da conta: o ficheiro `api/v1/config.local.php` já está configurado com `'DB_HOST' => 'localhost'` e `'DB_PORT' => '3306'`. Caso o suporte da AngoWeb indique um hostname diferente (ex.: `mysql.angoweb.ao`), altere apenas `'DB_HOST'`.
2. **Ordem de importação no phpMyAdmin** (selecione a base `ittticao_cacuaco` à esquerda antes de importar):
   1. `sql/v2/01_criar_configurar_bd.sql` *(se o phpMyAdmin bloquear `CREATE DATABASE`, ignore esta linha ou importe a partir do ficheiro 02)*
   2. `sql/v2/02_tabelas_centrais.sql`
   3. `sql/v2/03_tabelas_institucionais_admin.sql`
   4. `sql/v2/04_tabelas_modulos_municipais.sql`
   5. `sql/v2/05_tabelas_relacionamento.sql`
   6. `sql/v2/06_tabelas_historico_auditoria_notificacoes.sql`
   7. `sql/v2/07_indices_restricoes_fks.sql`
   8. `sql/v2/08_dados_iniciais_indispensaveis.sql` *(6 perfis, módulos, direções e matriz de permissões)*
   9. `sql/v2/09_sementes_catalogos_cacuaco.sql` *(distritos, bairros, categorias, conselhos e configurações base — **sem escolas, hospitais, notícias, protocolos ou utilizadores fictícios**)*
   10. `sql/v2/11_seguranca_login_e_leituras.sql` *(rate limiting de login + leituras individuais por utilizador)*
   11. `sql/v2/12_corrigir_permissoes_gestor_direcao.sql` *(idempotente — concede o módulo `direcoes` ao perfil `gestor_direcao`; na AngoWeb atual a permissão `gestor_direcao | direcoes | visualizar | 1` já foi aplicada manualmente e confirmada)*

*(O ficheiro `sql/v2/10_tabela_teste_isolada.sql` é apenas opcional para o teste técnico de comunicação.)*

Todos os scripts utilizam `CREATE TABLE IF NOT EXISTS` / `ON DUPLICATE KEY UPDATE` / `INSERT IGNORE` e **não apagam dados existentes**. Em instalações já ativas (como a AngoWeb com as 17 contas instaladas), **não reinstale a base completa**.

---

## 5. Criação Segura das Contas Administrativas Iniciais

O site inicia com **zero instituições, notícias, eventos, protocolos ou utilizadores fictícios**.

> **Nota para a instalação atual na AngoWeb:** as **17 contas administrativas** (dos 6 perfis: `admin_geral`, `admin_tecnico`, `secretaria_geral`, `admin_plataforma`, `gestor_direcao` e `coordenador_instituicao`) **já estão instaladas**. **Não volte a executar `install_contas_cli.php`**, não recrie contas e **não reative** os 2 coordenadores pendentes sem instituição atribuída. A ausência de `contas_iniciais.local.php` após a instalação inicial é intencional (mantenha apenas `contas_iniciais.local.php.example` como modelo).

Para **novas instalações do zero** (armazenadas com `password_hash()` e troca obrigatória de palavra-passe no 1.º acesso):

1. Aceda ao **Terminal do cPanel** ou **SSH** na AngoWeb e navegue até à pasta do site.
2. Execute primeiro em modo simulação (não altera a base):
   ```bash
   php api/v1/install_contas_cli.php --dry-run
   ```
3. Confirme que os nomes, e-mails e funções se aplicam à instalação **Cacuaco ITTTIC**.
   - As contas de `coordenador_instituicao` (`coordenador.escola4002@cacuaco.gov.ao` e `coordenador.hospital@cacuaco.gov.ao`) e `gestor.direcao@cacuaco.gov.ao` ficam automaticamente com **`estado = 'pendente'`** e **`instituicao_id = NULL`**, sem conceder acesso a nenhuma instituição enquanto não forem associadas a registos reais.
4. Execute a instalação real:
   ```bash
   php api/v1/install_contas_cli.php
   ```
   *(Opcional: para omitir coordenadores pendentes use `--skip-coordinators`; para criar apenas contas específicas use `--only-emails=admin.geral@cacuaco.gov.ao,secretariageral@cacuaco.gov.ao`.)*
5. Depois de confirmar o primeiro login e a troca obrigatória de palavra-passe, **remova** `api/v1/contas_iniciais.local.php` do servidor.

> Alternativa manual (apenas para o primeiro `admin_geral`): `php api/v1/setup_admin_cli.php`.

---

## 6. Configuração do Domínio e HTTPS

1. Aponte o domínio ou subdomínio para a pasta onde colocou `index.html`, `assets/` e `api/`.
2. Ative o **SSL/TLS (AutoSSL / Let's Encrypt)** no cPanel da AngoWeb.
3. Depois do HTTPS estar funcional, descomente o bloco **#5. HTTPS em produção** no final do `.htaccess` raiz para forçar redirecionamento 301 para HTTPS.
4. Se o frontend e a API estiverem em subdomínios distintos, adicione as origens exatas em `'CORS_ALLOWED_ORIGINS'` no `api/v1/config.local.php`.

---

## 7. Checklist de Validação Obrigatória na AngoWeb (Pós-Publicação)

*(Estes testes exigem um servidor Apache/PHP/MySQL real e devem ser executados após o upload.)*

1. Abrir `/api/v1/health.php` → deve responder HTTP 200 JSON sem erros PHP.
2. Confirmar que `/api/v1/config.local.php`, `/api/v1/contas_iniciais.local.php`, `/api/v1/install_contas_cli.php`, `/storage/private/` e ficheiros `.sql` devolvem **HTTP 403**.
3. Colocar temporariamente um ficheiro `teste.php` em `uploads/` e confirmar que **não executa** (HTTP 403) — remover logo em seguida.
4. Iniciar sessão com `admin.geral@cacuaco.gov.ao` → confirmar **modal obrigatório de troca de senha** e bloqueio HTTP 428 até alterar.
5. Testar 6 tentativas seguidas com senha errada → confirmar bloqueio **HTTP 429** por 15 minutos.
6. Confirmar contadores iniciais do painel em **0** para escolas, hospitais, notícias, eventos e protocolos (e contagem real de direções vindas do MySQL).
7. Testar permissões dos 6 perfis (`admin_geral`, `admin_tecnico`, `secretaria_geral`, `admin_plataforma`, `gestor_direcao`, `coordenador_instituicao`):
   - `admin_plataforma` consegue guardar configurações do portal (HTTP 200).
   - Nenhum utilizador consegue alterar o próprio perfil ou estado (HTTP 403).
   - `gestor_direcao` só vê/edita registos da sua direção.
   - `coordenador_instituicao` só acede à sua instituição após associação real.
8. Testar upload de PDF e imagem (JPG/PNG/WebP), confirmar gravação em disco e bloqueio de ficheiros `.php` disfarçados.
9. Testar criação, edição e eliminação de um protocolo de direção (confirmar após F5 que deixou de aparecer).
10. Verificar que um comunicado enviado para uma direção/todos mantém estado de leitura individual por utilizador.
11. Confirmar ausência de erros no Console do browser (F12) e na aba Network, bem como no `error_log` do PHP no cPanel.
