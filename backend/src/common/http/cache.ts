/**
 * Para lo que no cambia nunca en la misma dirección (archivos subidos, logo con ?v=): el navegador
 * lo guarda un año y no lo vuelve a pedir. "private" = solo en el navegador de quien lo abrió.
 */
export const IMMUTABLE_PRIVATE = 'private, max-age=31536000, immutable';
