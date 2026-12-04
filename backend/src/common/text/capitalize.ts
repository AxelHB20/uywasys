/**
 * Primera letra en mayúscula (nombres de servicios y productos): "consulta general" →
 * "Consulta general". Solo toca la primera letra si está en minúscula: el resto queda
 * como lo escribieron ("INYECTABLE ALERGIA", "NexGard" no cambian).
 */
export function capitalizeFirst(value: string): string {
  const first = value.charAt(0);
  return first === first.toLocaleLowerCase('es-PE') &&
    first !== first.toLocaleUpperCase('es-PE')
    ? first.toLocaleUpperCase('es-PE') + value.slice(1)
    : value;
}

/** Para @Transform: quita espacios y pone la primera letra en mayúscula */
export const trimCapitalized = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? capitalizeFirst(value.trim()) : value;
