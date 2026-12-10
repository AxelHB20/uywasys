import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const RUC_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const RUC_PREFIXES = ['10', '15', '16', '17', '20'];

/** Mismo algoritmo que el backend (módulo 11 de SUNAT). */
export function isValidRuc(value: string): boolean {
  if (!/^\d{11}$/.test(value) || !RUC_PREFIXES.includes(value.slice(0, 2))) return false;
  const digits = value.split('').map(Number);
  const sum = RUC_WEIGHTS.reduce((acc, weight, i) => acc + weight * digits[i], 0);
  return (11 - (sum % 11)) % 10 === digits[10];
}

/** RUC opcional: vacío es válido; si se escribe algo, debe ser un RUC correcto. */
export const rucValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = String(control.value ?? '').trim();
  return !value || isValidRuc(value) ? null : { ruc: true };
};

export const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,100}$/;
export const PASSWORD_RULE = 'Al menos 8 caracteres, con letras y números';

/** Valida que dos campos del grupo coincidan (contraseña y su confirmación). */
export function matchFields(field: string, confirm: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const a = group.get(field)?.value;
    const b = group.get(confirm)?.value;
    return a && b && a !== b ? { mismatch: true } : null;
  };
}

/** Mensaje de error de la API, o uno genérico. */
/** Error pensado para mostrarse tal cual (p. ej. una foto que no se pudo preparar) */
export class UserFacingError extends Error {}

export function apiErrorMessage(
  error: unknown,
  fallback = 'No se pudo completar la acción. Inténtalo de nuevo.',
): string {
  if (error instanceof UserFacingError) return error.message;
  const body =
    (error as {
      error?: { message?: string; errors?: string[]; reference?: string };
      status?: number;
    } | null) ?? null;
  if (body?.status === 0)
    return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  // El servidor se está reiniciando (p. ej. al publicar una versión): no es un error del sistema
  // (sin mensaje propio del sistema: la respuesta la dio el servidor web mientras la API arrancaba)
  if ([502, 503, 504].includes(body?.status ?? 0) && !body?.error?.message)
    return 'El sistema se está actualizando. Espera unos segundos e inténtalo de nuevo.';
  // Error inesperado del servidor: el código permite encontrarlo en los registros
  if ((body?.status ?? 0) >= 500) {
    const reference = body?.error?.reference;
    return reference
      ? `Ocurrió un error inesperado. Si se repite, avisa a soporte con el código ${reference}.`
      : 'Ocurrió un error inesperado. Inténtalo de nuevo en unos minutos.';
  }
  return body?.error?.errors?.[0] ?? body?.error?.message ?? fallback;
}

/**
 * Máximo de decimales que acepta el servidor (precio 2, cantidad y equivalencia 3, costo 4).
 * Sin esto el error llegaba recién al guardar y con un texto confuso.
 */
export function maxDecimals(max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as number | string | null;
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    const scaled = n * 10 ** max;
    return Math.abs(scaled - Math.round(scaled)) < 1e-6 ? null : { decimals: { max } };
  };
}

/** ¿El número tiene más decimales de los permitidos? (para listas sin FormControl) */
export function tooManyDecimals(value: unknown, max: number): boolean {
  return maxDecimals(max)({ value } as AbstractControl) !== null;
}

/** Datos extra de un error de la API (por ejemplo { visitId } en un 409). */
export function apiErrorDetails<T extends Record<string, unknown>>(error: unknown): Partial<T> {
  return ((error as { error?: { details?: T } } | null)?.error?.details ?? {}) as Partial<T>;
}
