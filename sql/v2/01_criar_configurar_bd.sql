-- =====================================================================
-- CACUACO ITTTIC — ETAPA 01: CRIAÇÃO E CONFIGURAÇÃO DA BASE DE DADOS
-- Compatível com MySQL 5.7+ / MySQL 8.0+ / MariaDB 10.2+ (InnoDB)
--
-- ATENÇÃO (alojamentos partilhados AngoWeb / cPanel):
-- No cPanel da AngoWeb, crie primeiro a base 'ittticao_cacuaco' e associe
-- o utilizador 'ittticao_cacuaco' com todos os privilégios necessários.
-- Se o utilizador não possuir privilégio CREATE DATABASE no phpMyAdmin,
-- selecione a base 'ittticao_cacuaco' no painel esquerdo e importe
-- diretamente a partir de 02_tabelas_centrais.sql (ou comente a linha CREATE DATABASE).
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `ittticao_cacuaco`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `ittticao_cacuaco`;

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+00:00';
SET sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
