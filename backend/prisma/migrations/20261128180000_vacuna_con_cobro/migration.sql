-- Vacuna o desparasitación aplicada en la atención: queda unida al cargo con el que se cobró
ALTER TABLE "immunizations" ADD COLUMN "charge_id" INTEGER;
CREATE UNIQUE INDEX "immunizations_charge_id_key" ON "immunizations"("charge_id");
ALTER TABLE "immunizations" ADD CONSTRAINT "immunizations_charge_id_fkey" FOREIGN KEY ("charge_id") REFERENCES "charges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
