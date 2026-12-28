-- =====================================================================
-- CACUACO DIGITAL — ETAPA 10: TABELA ISOLADA PARA TESTE DE COMUNICAÇÃO (FASE 2)
-- Finalidade: validar o fluxo real React -> PHP -> PDO -> MySQL -> PHP -> React
-- (INSERT, SELECT, UPDATE, DELETE) sem interferir em tabelas de produção.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `teste_comunicacao_fase2` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `codigo` VARCHAR(64) NOT NULL,
  `titulo` VARCHAR(180) NOT NULL,
  `estado` ENUM('ativo','atualizado','arquivado') NOT NULL DEFAULT 'ativo',
  `payload_json` TEXT DEFAULT NULL,
  `criado_por_id` BIGINT UNSIGNED DEFAULT NULL,
  `criado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_teste_fase2_codigo` (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
