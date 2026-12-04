-- Servicios, productos y mascotas: primera letra en mayúscula ("consulta general" → "Consulta general").
-- Solo cuando empieza en minúscula; el resto del nombre queda igual. Los comprobantes ya
-- emitidos guardan su propia descripción y no cambian.

UPDATE care_services s
SET name = upper(left(s.name, 1)) || substr(s.name, 2)
WHERE left(s.name, 1) <> upper(left(s.name, 1))
  -- Si ya existe el mismo nombre con mayúscula en la clínica, se deja (nombre único por clínica)
  AND NOT EXISTS (
    SELECT 1 FROM care_services o
    WHERE o.clinic_id = s.clinic_id
      AND o.id <> s.id
      AND o.name = upper(left(s.name, 1)) || substr(s.name, 2)
  );

UPDATE products
SET name = upper(left(name, 1)) || substr(name, 2)
WHERE left(name, 1) <> upper(left(name, 1));

-- Mascotas: igual ("wafles" → "Wafles")
UPDATE pets
SET name = upper(left(name, 1)) || substr(name, 2)
WHERE left(name, 1) <> upper(left(name, 1));
