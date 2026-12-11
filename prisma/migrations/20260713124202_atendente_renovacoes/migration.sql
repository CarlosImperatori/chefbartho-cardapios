-- Dá acesso à área de Renovações para o perfil ATENDENTE (idempotente).
INSERT INTO "RolePermission" ("id", "role", "area")
SELECT 'seed-atendente-renovacoes', 'ATENDENTE', 'renovacoes'
WHERE NOT EXISTS (
  SELECT 1 FROM "RolePermission"
  WHERE "role" = 'ATENDENTE' AND "area" = 'renovacoes'
);
