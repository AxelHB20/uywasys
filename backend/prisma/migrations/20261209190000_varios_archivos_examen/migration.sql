-- Exámenes: un resultado puede tener varios archivos
ALTER TABLE "attachments" ADD COLUMN "lab_order_id" INTEGER;

CREATE INDEX "attachments_lab_order_id_idx" ON "attachments"("lab_order_id");

ALTER TABLE "attachments" ADD CONSTRAINT "attachments_lab_order_id_fkey" FOREIGN KEY ("lab_order_id") REFERENCES "lab_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Los resultados que ya tenían su archivo lo conservan
UPDATE "attachments" a SET "lab_order_id" = l."id"
FROM "lab_orders" l
WHERE l."attachment_id" = a."id" AND a."lab_order_id" IS NULL;
