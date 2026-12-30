-- =====================================================================
-- CACUACO ITTTIC — ETAPA 11: RATE LIMITING DE LOGIN E LEITURAS INDIVIDUAIS
-- Script 100% idempotente e não destrutivo (sem DROP / TRUNCATE / DELETE).
-- Compatível com MySQL 5.7+ / MySQL 8.0+ / MariaDB 10.2+ (InnoDB / utf8mb4).
-- Dependência: executar após 06_tabelas_historico_auditoria_notificacoes.sql
-- =====================================================================

-- Controlo persistente de tentativas de autenticação (proteção contra força bruta)
CREATE TABLE IF NOT EXISTS `login_tentativas` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `chave_hash` CHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `ip_origem` VARCHAR(45) NOT NULL,
  `sucesso` TINYINT(1) NOT NULL DEFAULT 0,
  `criado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_login_tentativas_chave_data` (`chave_hash`, `sucesso`, `criado_em`),
  KEY `idx_login_tentativas_ip_data` (`ip_origem`, `sucesso`, `criado_em`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Estado individual de leitura/arquivamento de comunicados por utilizador
-- Impede que um único utilizador marque um comunicado broadcast como lido para todos
CREATE TABLE IF NOT EXISTS `comunicado_leituras` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `comunicado_id` BIGINT UNSIGNED NOT NULL,
  `utilizador_id` BIGINT UNSIGNED NOT NULL,
  `estado_leitura` ENUM('nao_lido','lido','arquivado') NOT NULL DEFAULT 'lido',
  `lido_em` DATETIME DEFAULT NULL,
  `arquivado_em` DATETIME DEFAULT NULL,
  `atualizado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_comunicado_leitura_user` (`comunicado_id`, `utilizador_id`),
  KEY `idx_comunicado_leitura_uid` (`utilizador_id`),
  CONSTRAINT `fk_com_leit_com` FOREIGN KEY (`comunicado_id`) REFERENCES `comunicados` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `fk_com_leit_usr` FOREIGN KEY (`utilizador_id`) REFERENCES `utilizadores` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Estado individual de leitura de notificações broadcast por utilizador
CREATE TABLE IF NOT EXISTS `notificacao_leituras` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `notificacao_id` BIGINT UNSIGNED NOT NULL,
  `utilizador_id` BIGINT UNSIGNED NOT NULL,
  `lida_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notif_leitura_user` (`notificacao_id`, `utilizador_id`),
  KEY `idx_notif_leitura_uid` (`utilizador_id`),
  CONSTRAINT `fk_notif_leit_notif` FOREIGN KEY (`notificacao_id`) REFERENCES `notificacoes` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `fk_notif_leit_usr` FOREIGN KEY (`utilizador_id`) REFERENCES `utilizadores` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
