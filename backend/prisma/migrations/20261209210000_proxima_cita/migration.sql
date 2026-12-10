-- Atención: próxima cita recomendada por el veterinario
ALTER TABLE "visits" ADD COLUMN "next_visit_on" DATE;

-- Cita agendada desde esa recomendación
ALTER TABLE "appointments" ADD COLUMN "from_visit_id" INTEGER;

CREATE INDEX "appointments_from_visit_id_idx" ON "appointments"("from_visit_id");

ALTER TABLE "appointments" ADD CONSTRAINT "appointments_from_visit_id_fkey" FOREIGN KEY ("from_visit_id") REFERENCES "visits"("id") ON DELETE SET NULL ON UPDATE CASCADE;
