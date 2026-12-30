# Guia de Backup, Restauração e Instalação — MySQL v2 (Cacuaco Digital)

> **Regra obrigatória:** execute primeiro numa base de dados de **teste/staging**. Nunca sobrescreva a base de produção nem execute `DROP`/`TRUNCATE`.

## 1. Plano de Backup (Antes de qualquer operação real)

### Via CLI (`mysqldump`)
```bash
# Backup completo da base atual (estrutura + dados + rotinas)
mysqldump --single-transaction --routines --triggers --default-character-set=utf8mb4 \
  -h "$DB_HOST" -u "$DB_USER" -p "$DB_NAME" > "backup_cacuaco_$(date +%Y%m%d_%H%M%S).sql"

# Validar ficheiro gerado (não vazio e contém dump completo)
tail -n 5 backup_cacuaco_*.sql
```

### Via phpMyAdmin (AngoWeb / cPanel)
1. Aceda ao phpMyAdmin → selecione a base atual.
2. Separador **Exportar** → Método **Personalizado** → formato **SQL**, UTF-8, incluir estrutura e dados, adicionar `CREATE TABLE IF NOT EXISTS`.
3. Guarde o ficheiro `.sql` fora da pasta pública do servidor e numa cópia offline.

### Teste de Restauração (obrigatório antes da produção)
1. Crie uma base temporária `cacuaco_restore_test`.
2. Importe o backup para essa base temporária.
3. Confirme contagem de registos por tabela:
   ```sql
   SELECT table_name, table_rows
   FROM information_schema.tables
   WHERE table_schema = 'cacuaco_restore_test';
   ```

## 2. Ordem de Instalação dos Scripts SQL v2 (base nova/vazia)

1. `01_criar_configurar_bd.sql` *(em alojamento partilhado, crie a BD pelo painel e execute `USE` + `SET`)*
2. `02_tabelas_centrais.sql` (6 tabelas)
3. `03_tabelas_institucionais_admin.sql` (13 tabelas)
4. `04_tabelas_modulos_municipais.sql` (18 tabelas)
5. `05_tabelas_relacionamento.sql` (8 tabelas)
6. `06_tabelas_historico_auditoria_notificacoes.sql` (3 tabelas)
7. `07_indices_restricoes_fks.sql` (índices + FKs sem desligar `FOREIGN_KEY_CHECKS`)
8. `08_dados_iniciais_indispensaveis.sql` (6 perfis, 13 módulos, 12 direções e matriz `perfil_permissoes`)
9. `09_sementes_catalogos_cacuaco.sql` (distritos, bairros, categorias de instituição, conselhos e configurações iniciais — idempotente)
10. `10_tabela_teste_isolada.sql` (tabela isolada `teste_comunicacao_fase2` para validação real sem afetar dados de produção)
11. `11_seguranca_login_e_leituras.sql` (rate limiting de login e leituras individuais por utilizador)
12. `12_corrigir_permissoes_gestor_direcao.sql` (correção idempotente do módulo `direcoes` para `gestor_direcao` — já aplicada manualmente na AngoWeb como `gestor_direcao | direcoes | visualizar | 1`)
13. `13_integridade_coordenador_instituicao.sql` (diagnóstico de órfãos legados e triggers `BEFORE INSERT`/`BEFORE UPDATE` impedindo `coordenador_instituicao` sem instituição real)

## 3. Verificação Prévia Antes de Executar Sementes em Base Existente

```sql
SELECT table_name, table_rows
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN ('direcoes','categorias_instituicao','distritos','bairros','perfis_acesso','utilizadores');

SELECT COUNT(*) AS total_distritos FROM distritos;
SELECT COUNT(*) AS total_bairros FROM bairros;
SELECT COUNT(*) AS total_categorias FROM categorias_instituicao;
```

## 4. Criação do Primeiro Administrador (Sem Senha Fixa)

Execute exclusivamente por linha de comando (SSH/terminal):
```bash
php api/v1/setup_admin_cli.php
```
O script recusa execução via HTTP e grava a palavra-passe apenas como hash seguro (`password_hash`).

> **Nota sobre reexecução:** Os scripts `02..06`, `08` e `09` são idempotentes (`CREATE TABLE IF NOT EXISTS` / `ON DUPLICATE KEY UPDATE`). O script `07_indices_restricoes_fks.sql` utiliza `CREATE INDEX` e `ALTER TABLE ... ADD CONSTRAINT` e deve ser executado **uma única vez** numa instalação limpa.

## 5. Configuração da Ligação PHP (`config.local.php`)

Copie `api/v1/config.local.php.example` para `api/v1/config.local.php` (nunca versionado) e preencha apenas no servidor de destino (XAMPP ou AngoWeb): `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `CORS_ALLOWED_ORIGINS` e diretórios de upload.

## 6. Sequência de Migração a Partir do Firestore (CLI)

Consulte `api/v1/migracao/README_MIGRACAO_FIRESTORE.md` para o inventário completo e o script de exportação read-only. Ordem obrigatória:

1. **Dry-run dos dados:** `php api/v1/migracao/importar_firestore_cli.php --file=storage/migracao/firestore_export.json --report=storage/migracao/relatorio_dry_run.json`
2. **Importação idempotente:** repetir com `--apply` (ou `--apply --update` para atualizar registos não conflituantes).
3. **Migração e validação de ficheiros/imagens:** `php api/v1/migracao/migrar_ficheiros_cli.php --file=storage/migracao/firestore_export.json --source-dir=storage/migracao/ficheiros --apply --report=storage/migracao/relatorio_ficheiros.json`
4. **Reconciliação final:** `php api/v1/migracao/reconciliar_cli.php --file=storage/migracao/firestore_export.json --report=storage/migracao/relatorio_reconciliacao.json`
