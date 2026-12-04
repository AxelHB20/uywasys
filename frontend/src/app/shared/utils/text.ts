/**
 * Primera letra en mayúscula solo si está en minúscula: "consulta general" → "Consulta general";
 * "INYECTABLE ALERGIA" o "NexGard" no cambian. Igual que el servidor (common/text/capitalize).
 */
export function capitalizeFirst(value: string): string {
  const first = value.charAt(0);
  return first === first.toLocaleLowerCase('es-PE') && first !== first.toLocaleUpperCase('es-PE')
    ? first.toLocaleUpperCase('es-PE') + value.slice(1)
    : value;
}
