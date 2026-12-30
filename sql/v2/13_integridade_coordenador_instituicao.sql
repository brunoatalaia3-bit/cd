-- =====================================================================
-- CACUACO DIGITAL — ETAPA 13: INTEGRIDADE REFERENCIAL COORDENADOR -> INSTITUIÇÃO
-- Regra de negócio: um coordenador_instituicao (ambito='instituicao') NÃO
-- pode ser criado nem permanecer ativo/pendente sem uma instituição real
-- e não eliminada em `instituicoes`, pertencente à mesma `direcao_id`.
--
-- Execução manual (NÃO automática). Antes de aplicar em produção:
--   1. Faça backup da base de dados.
--   2. Execute primeiro o SELECT de diagnóstico abaixo.
--   3. Regularize ou desative (estado='inativo') eventuais contas pendentes
--      legadas sem instituição atribuída.
-- =====================================================================

-- 1) DIAGNÓSTICO SOMENTE LEITURA: coordenadores sem instituição válida
SELECT
  u.id,
  u.nome_completo,
  u.email,
  p.codigo AS perfil,
  u.ambito,
  u.estado,
  u.direcao_id,
  u.instituicao_id,
  i.nome AS instituicao_nome,
  i.eliminado_em AS instituicao_eliminada_em
FROM `utilizadores` u
JOIN `perfis_acesso` p ON p.id = u.perfil_id
LEFT JOIN `instituicoes` i ON i.id = u.instituicao_id
WHERE u.eliminado_em IS NULL
  AND (p.codigo = 'coordenador_instituicao' OR u.ambito = 'instituicao')
  AND (
    u.instituicao_id IS NULL
    OR i.id IS NULL
    OR i.eliminado_em IS NOT NULL
    OR (u.direcao_id IS NOT NULL AND u.direcao_id <> i.direcao_id)
  );

-- 2) OPCIONAL (MANUAL — DESCOMENTE APENAS SE DECIDIR DESATIVAR ÓRFÃOS LEGADOS):
-- UPDATE `utilizadores` u
-- JOIN `perfis_acesso` p ON p.id = u.perfil_id
-- LEFT JOIN `instituicoes` i ON i.id = u.instituicao_id
-- SET u.estado = 'inativo', u.instituicao_id = NULL, u.atualizado_em = UTC_TIMESTAMP()
-- WHERE u.eliminado_em IS NULL
--   AND (p.codigo = 'coordenador_instituicao' OR u.ambito = 'instituicao')
--   AND (u.instituicao_id IS NULL OR i.id IS NULL OR i.eliminado_em IS NOT NULL);

-- 3) TRIGGERS DE INTEGRIDADE (MySQL 5.7+ / 8.0+ / MariaDB 10.2+)
-- Impede qualquer INSERT de coordenador sem instituição válida e impede qualquer
-- UPDATE que mantenha um coordenador ativo/pendente/suspenso sem instituição.
DROP TRIGGER IF EXISTS `trg_utilizadores_coordenador_bi`;
DROP TRIGGER IF EXISTS `trg_utilizadores_coordenador_bu`;

DELIMITER $$

CREATE TRIGGER `trg_utilizadores_coordenador_bi`
BEFORE INSERT ON `utilizadores`
FOR EACH ROW
BEGIN
  DECLARE v_perfil_codigo VARCHAR(60);
  DECLARE v_inst_dir_id BIGINT UNSIGNED;
  DECLARE v_inst_elim DATETIME;

  SELECT `codigo` INTO v_perfil_codigo
  FROM `perfis_acesso`
  WHERE `id` = NEW.`perfil_id`
  LIMIT 1;

  IF (v_perfil_codigo = 'coordenador_instituicao' OR NEW.`ambito` = 'instituicao') THEN
    IF NEW.`instituicao_id` IS NULL OR NEW.`instituicao_id` = 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Integridade violada: coordenador de instituição exige instituicao_id válido.';
    END IF;

    SELECT `direcao_id`, `eliminado_em`
      INTO v_inst_dir_id, v_inst_elim
    FROM `instituicoes`
    WHERE `id` = NEW.`instituicao_id`
    LIMIT 1;

    IF v_inst_dir_id IS NULL OR v_inst_elim IS NOT NULL THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Integridade violada: instituição atribuída não existe ou foi arquivada.';
    END IF;

    IF NEW.`direcao_id` IS NOT NULL AND NEW.`direcao_id` <> v_inst_dir_id THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Integridade violada: direcao_id do coordenador diverge da direção da instituição.';
    END IF;

    SET NEW.`ambito` = 'instituicao';
    SET NEW.`direcao_id` = v_inst_dir_id;
  END IF;
END$$

CREATE TRIGGER `trg_utilizadores_coordenador_bu`
BEFORE UPDATE ON `utilizadores`
FOR EACH ROW
BEGIN
  DECLARE v_perfil_codigo VARCHAR(60);
  DECLARE v_inst_dir_id BIGINT UNSIGNED;
  DECLARE v_inst_elim DATETIME;

  SELECT `codigo` INTO v_perfil_codigo
  FROM `perfis_acesso`
  WHERE `id` = NEW.`perfil_id`
  LIMIT 1;

  -- Permite desativação lógica/inativação de registos legados órfãos,
  -- mas bloqueia qualquer tentativa de manter ou ativar coordenador sem instituição válida.
  IF (v_perfil_codigo = 'coordenador_instituicao' OR NEW.`ambito` = 'instituicao')
     AND NEW.`eliminado_em` IS NULL
     AND NEW.`estado` <> 'inativo' THEN

    IF NEW.`instituicao_id` IS NULL OR NEW.`instituicao_id` = 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Integridade violada: coordenador de instituição não pode permanecer sem instituicao_id.';
    END IF;

    SELECT `direcao_id`, `eliminado_em`
      INTO v_inst_dir_id, v_inst_elim
    FROM `instituicoes`
    WHERE `id` = NEW.`instituicao_id`
    LIMIT 1;

    IF v_inst_dir_id IS NULL OR v_inst_elim IS NOT NULL THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Integridade violada: instituição atribuída não existe ou foi arquivada.';
    END IF;

    IF NEW.`direcao_id` IS NOT NULL AND NEW.`direcao_id` <> v_inst_dir_id THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Integridade violada: direcao_id do coordenador diverge da direção da instituição.';
    END IF;

    SET NEW.`ambito` = 'instituicao';
    SET NEW.`direcao_id` = v_inst_dir_id;
  END IF;
END$$

DELIMITER ;
