-- Etapa 12 — Correção idempotente de permissões do perfil gestor_direcao (AngoWeb / MySQL)
-- Motivo: Os endpoints programas/, operacoes/ e avisos/ verificam o módulo 'direcoes'
-- (mantendo isolamento estrito ao direcao_id do próprio utilizador no backend PHP).
-- Nota: Em produção na AngoWeb, a permissão (gestor_direcao | direcoes | visualizar | 1)
-- já foi aplicada manualmente e confirmada. Este script é idempotente e não apaga dados.
-- Execute apenas se precisar garantir todas as ações do módulo 'direcoes' para gestor_direcao.

SET NAMES utf8mb4;

INSERT INTO `perfil_permissoes` (`perfil_id`, `modulo_id`, `acao`, `permitido`)
SELECT p.id, m.id, a.acao, 1
FROM `perfis_acesso` p
JOIN `modulos_sistema` m ON m.codigo = 'direcoes'
CROSS JOIN (
  SELECT 'visualizar' AS acao
  UNION ALL SELECT 'criar'
  UNION ALL SELECT 'editar'
  UNION ALL SELECT 'eliminar'
  UNION ALL SELECT 'despachar'
  UNION ALL SELECT 'aprovar'
) a
WHERE p.codigo = 'gestor_direcao'
ON DUPLICATE KEY UPDATE `permitido` = VALUES(`permitido`);
