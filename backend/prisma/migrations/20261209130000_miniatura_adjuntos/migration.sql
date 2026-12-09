-- Miniatura de las imágenes adjuntas: la lista de archivos no baja la imagen completa
ALTER TABLE "attachment_files" ADD COLUMN "thumb" BYTEA;
