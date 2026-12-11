-- Backfill dos cardápios APROVADOS antes do registro de "quem autorizou".
-- Aproximação escolhida: quem CRIOU o cardápio como autorizador e a data de
-- criação como data/hora da autorização. Só afeta os aprovados por atendente
-- (não os aprovados pelo próprio cliente) e que ainda não têm registro.
UPDATE "Menu"
SET "approvedByName" = COALESCE(
      (SELECT "name" FROM "User" WHERE "User"."id" = "Menu"."createdById"),
      ''
    ),
    "approvedAt" = "createdAt"
WHERE "status" = 'APROVADO'
  AND ("approvedByName" IS NULL OR "approvedByName" = '')
  AND "approvedAt" IS NULL
  AND ("clientAction" IS NULL OR "clientAction" <> 'APROVOU');
