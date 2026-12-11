/**
 * Receta en lenguaje del dueño: qué tipo de medicamento es (crema, gotas…), qué botones de
 * cantidad y lugar sugerir, y la frase completa que sale impresa, en «Para el dueño», en el portal
 * y en el historial: «Aplicar una capa fina en la zona afectada, cada 12 horas, por 7 días.
 * Uso externo.». Lo que el médico escribe a mano siempre se respeta.
 */

export type RxKind =
  | 'tablet'
  | 'liquid'
  | 'drops'
  | 'oral'
  | 'topical'
  | 'otic'
  | 'eye'
  | 'pipette'
  | 'shampoo'
  | 'powder'
  | 'spray'
  | 'collar'
  | 'injectable';

export interface RxChip {
  label: string;
  value: string;
}

export interface RxKindInfo {
  kind: RxKind;
  /** Cantidad con un toque (llena «Dosis») */
  qty: RxChip[];
  /** Lugar con un toque (se guarda junto a la vía: «Ótica · ambos oídos») */
  sites: RxChip[];
  /** Vía que se pone sola al elegir el producto */
  route: string | null;
  /** Dosis ya puesta cuando el producto se reconoce por su nombre */
  preset: string | null;
  /** Lugar ya puesto cuando el producto se reconoce por su nombre */
  presetSite: string | null;
  /** Se entrega por unidades contables (tabletas): se puede calcular cuánto entregar */
  countable: boolean;
  dosePlaceholder: string;
  instructionsPlaceholder: string;
}

/** Los botones de «¿Qué tipo de medicamento es?» */
export const RX_KIND_CHOICES: { kind: RxKind | 'other'; label: string }[] = [
  { kind: 'tablet', label: 'Tableta' },
  { kind: 'topical', label: 'Crema o pomada' },
  { kind: 'otic', label: 'Gotas óticas' },
  { kind: 'eye', label: 'Colirio o ungüento ojos' },
  { kind: 'liquid', label: 'Jarabe' },
  { kind: 'powder', label: 'Polvo o sobre' },
  { kind: 'spray', label: 'Spray' },
  { kind: 'pipette', label: 'Pipeta' },
  { kind: 'collar', label: 'Collar' },
  { kind: 'injectable', label: 'Inyectable' },
  { kind: 'other', label: 'Otro' },
];

export const DEFAULT_DOSE_PLACEHOLDER = 'Ej.: 1 tableta · capa fina · 5 ml';
export const DEFAULT_INSTRUCTIONS_PLACEHOLDER = 'Indicaciones: con comida, partir la tableta…';

const chips = (...pairs: [string, string?][]): RxChip[] =>
  pairs.map(([label, value]) => ({ label, value: value ?? label }));

const TABLET_QTY = chips(['½ tableta'], ['1 tableta'], ['2 tabletas']);

const KINDS: Record<RxKind, Omit<RxKindInfo, 'kind'>> = {
  tablet: {
    qty: TABLET_QTY,
    sites: [],
    route: 'Oral',
    preset: null,
    presetSite: null,
    countable: true,
    dosePlaceholder: '1 tableta',
    instructionsPlaceholder: 'Ej.: con comida, partir la tableta',
  },
  liquid: {
    qty: chips(['2,5 ml'], ['5 ml'], ['10 ml']),
    sites: [],
    route: 'Oral',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: '5 ml',
    instructionsPlaceholder: 'Ej.: agitar antes de usar',
  },
  drops: {
    qty: chips(['2 gotas'], ['5 gotas'], ['10 gotas']),
    sites: [],
    route: 'Oral',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: '5 gotas',
    instructionsPlaceholder: 'Ej.: directo en la boca o con un poco de comida',
  },
  oral: {
    qty: [...TABLET_QTY, ...chips(['5 ml'])],
    sites: [],
    route: 'Oral',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: '1 tableta',
    instructionsPlaceholder: 'Ej.: con comida',
  },
  topical: {
    qty: chips(['Capa fina'], ['Cantidad suficiente']),
    sites: chips(['Zona afectada', 'la zona afectada']),
    route: 'Tópica',
    preset: 'Capa fina',
    presetSite: 'la zona afectada',
    countable: false,
    dosePlaceholder: 'Capa fina',
    instructionsPlaceholder: 'Ej.: limpiar la zona antes de aplicar',
  },
  otic: {
    qty: chips(['1 gota'], ['2 gotas'], ['4 gotas']),
    sites: chips(
      ['Ambos oídos', 'ambos oídos'],
      ['Oído derecho', 'el oído derecho'],
      ['Oído izquierdo', 'el oído izquierdo'],
    ),
    route: 'Ótica',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: '4 gotas',
    instructionsPlaceholder: 'Ej.: limpiar el oído antes de aplicar',
  },
  eye: {
    qty: chips(['1 gota'], ['2 gotas'], ['1 cm de ungüento']),
    sites: chips(
      ['Ambos ojos', 'ambos ojos'],
      ['Ojo derecho', 'el ojo derecho'],
      ['Ojo izquierdo', 'el ojo izquierdo'],
    ),
    route: 'Oftálmica',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: '1 gota',
    instructionsPlaceholder: 'Ej.: no tocar el ojo con la punta del frasco',
  },
  pipette: {
    qty: chips(['1 pipeta']),
    sites: chips(['En la nuca', 'la nuca, directo sobre la piel']),
    route: 'Tópica',
    preset: '1 pipeta',
    presetSite: 'la nuca, directo sobre la piel',
    countable: false,
    dosePlaceholder: '1 pipeta',
    instructionsPlaceholder: 'Ej.: no bañar 2 días antes ni después',
  },
  shampoo: {
    qty: chips(['Bañar con el shampoo']),
    sites: [],
    route: 'Tópica',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: 'Bañar con el shampoo',
    instructionsPlaceholder: 'Ej.: dejar actuar 10 minutos y enjuagar',
  },
  powder: {
    qty: chips(['½ sobre'], ['1 sobre']),
    sites: [],
    route: 'Oral',
    preset: '1 sobre',
    presetSite: null,
    countable: false,
    dosePlaceholder: '1 sobre',
    instructionsPlaceholder: 'Ej.: mezclar con un poco de comida húmeda',
  },
  spray: {
    qty: chips(['1 disparo'], ['2 disparos'], ['3 disparos']),
    sites: chips(['Zona afectada', 'la zona afectada']),
    route: 'Tópica',
    preset: null,
    presetSite: 'la zona afectada',
    countable: false,
    dosePlaceholder: '2 disparos',
    instructionsPlaceholder: 'Ej.: a 15 cm de distancia, sin tocar los ojos',
  },
  collar: {
    qty: chips(['1 collar']),
    sites: chips(['En el cuello', 'el cuello']),
    route: 'Tópica',
    preset: '1 collar',
    presetSite: 'el cuello',
    countable: false,
    dosePlaceholder: '1 collar',
    instructionsPlaceholder: 'Ej.: ajustar dejando dos dedos de espacio',
  },
  injectable: {
    qty: [],
    sites: [],
    route: 'Subcutánea',
    preset: null,
    presetSite: null,
    countable: false,
    dosePlaceholder: '0,5 ml',
    instructionsPlaceholder: 'Indicaciones',
  },
};

/** Sin tildes y en minúsculas, para comparar */
export function normRx(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

/** «Ótica · ambos oídos» → vía «Ótica» y lugar «ambos oídos» */
export function splitRoute(route: string | null | undefined): { base: string; site: string } {
  const [base = '', ...rest] = (route ?? '').split(' · ');
  return { base: base.trim(), site: rest.join(' · ').trim() };
}

export function joinRoute(base: string, site: string): string {
  return site.trim() ? `${base.trim()} · ${site.trim()}` : base.trim();
}

/** El tipo, por el nombre del producto y su presentación (null si no se reconoce) */
export function kindFromName(text: string, baseUnit?: string | null): RxKind | null {
  const t = normRx(text);
  if (/pipeta|spot.?on/.test(t)) return 'pipette';
  if (/shampoo|champu/.test(t)) return 'shampoo';
  if (/\bcollar\b/.test(t)) return 'collar';
  if (/spray|aerosol/.test(t)) return 'spray';
  if (/colirio|oftalm/.test(t)) return 'eye';
  if (/\botic[oa]s?\b|oido/.test(t)) return 'otic';
  // Gel o pasta «oral» se toma: no es crema
  if (/\boral\b/.test(t) && /\bgel\b|pasta/.test(t)) return 'liquid';
  if (/crema|pomada|unguento|\bgel\b|locion|topic|cicatriz/.test(t)) return 'topical';
  if (/jarabe|suspension|solucion oral|elixir/.test(t)) return 'liquid';
  // «Sobre x 10 tabletas», «Tubo x 20 comprimidos»: manda lo que trae adentro
  if (/tableta|comprimido|capsula|gragea/.test(t)) return 'tablet';
  if (/\btubo\b/.test(t)) return 'topical';
  if (/\bsobres?\b|\bpolvo\b/.test(t)) return 'powder';
  if (/\bgotas\b/.test(t)) return 'drops';
  if (baseUnit === 'TABLET') return 'tablet';
  return null;
}

/** El tipo, por la vía que eligió el médico */
export function kindFromRoute(route: string | null | undefined): RxKind | null {
  const base = normRx(splitRoute(route).base);
  if (!base) return null;
  if (base.startsWith('topic') || base.startsWith('cutane')) return 'topical';
  if (base.startsWith('otic')) return 'otic';
  if (base.startsWith('oftalm')) return 'eye';
  if (base === 'oral') return 'oral';
  if (/^(subcut|intramusc|intraven|endoven)/.test(base)) return 'injectable';
  return null;
}

const FAMILY: Record<RxKind, string> = {
  tablet: 'oral',
  liquid: 'oral',
  drops: 'oral',
  oral: 'oral',
  topical: 'topical',
  pipette: 'topical',
  shampoo: 'topical',
  powder: 'oral',
  spray: 'topical',
  collar: 'topical',
  otic: 'otic',
  eye: 'eye',
  injectable: 'injectable',
};

/**
 * Qué sugerir para un medicamento. Manda el nombre del producto; si no se reconoce, o si el
 * médico eligió una vía de otra familia (gotas que pasa a «Oftálmica»), manda la vía.
 */
export function rxKindInfo(
  name: string,
  route: string | null | undefined,
  baseUnit?: string | null,
  /** El tipo que eligió el médico en «¿Qué tipo de medicamento es?» */
  picked?: RxKind | null,
): RxKindInfo | null {
  const byName = kindFromName(name, baseUnit) ?? picked ?? null;
  const byRoute = kindFromRoute(route);
  const kind =
    byName && (!byRoute || FAMILY[byName] === FAMILY[byRoute]) ? byName : (byRoute ?? byName);
  return kind ? { kind, ...KINDS[kind] } : null;
}

const VERB: Record<string, string> = {
  oral: 'Dar',
  topica: 'Aplicar',
  cutanea: 'Aplicar',
  otica: 'Aplicar',
  oftalmica: 'Aplicar',
  rectal: 'Aplicar',
  nasal: 'Aplicar',
  subcutanea: 'Administrar',
  intramuscular: 'Administrar',
  intravenosa: 'Administrar',
  endovenosa: 'Administrar',
  inhalada: 'Administrar',
  inhalatoria: 'Administrar',
};
/** Vías que no se escriben «por vía …»: el lugar ya lo dice */
const NO_VIA = new Set(['topica', 'cutanea', 'otica', 'oftalmica']);
const EXTERNAL = new Set(['topica', 'cutanea', 'otica']);
const OWN_VERB =
  /^(dar|aplicar|administrar|colocar|instilar|banar|poner|frotar|untar|limpiar|inyectar)\b/;

/**
 * Lo escrito con la tecla de mayúsculas puesta se muestra normal («CADA 12 HORAS» → «cada 12
 * horas»); lo escrito mezclado («1 tableta de 5 mg») se respeta. Quita espacios de más.
 */
export function tidyText(value: string | null | undefined): string {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();
  const letters = text.replace(/[^\p{L}]/gu, '');
  return letters.length >= 3 && letters === letters.toLocaleUpperCase('es')
    ? text.toLocaleLowerCase('es')
    : text;
}

/** Igual que tidyText, pero con mayúscula al inicio (indicaciones) */
export function tidySentence(value: string | null | undefined): string {
  const text = tidyText(value);
  return text ? text[0].toLocaleUpperCase('es') + text.slice(1) : text;
}

/**
 * El nombre del medicamento como se muestra: una palabra larga escrita toda en mayúsculas pasa a
 * mayúscula inicial («DERMICARE6» → «Dermicare6»); las siglas cortas («B12», «UI») y lo escrito
 * mezclado («NaCl», «Otomax») se respetan.
 */
export function displayDrug(name: string): string {
  return name
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => {
      const letters = word.replace(/[^\p{L}]/gu, '');
      return letters.length >= 4 && letters === letters.toLocaleUpperCase('es')
        ? word[0] + word.slice(1).toLocaleLowerCase('es')
        : word;
    })
    .join(' ');
}

const trimDot = (s: string) => s.trim().replace(/\.+$/, '');
const lowerFirst = (s: string) =>
  s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s;
const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

type PosologyItem = {
  dose: string;
  route: string | null;
  frequency: string;
  duration: string;
};

/**
 * La indicación completa: «Dar 1 tableta por vía oral, cada 12 horas, por 7 días.».
 * Si la vía no se reconoce y la dosis no empieza con un verbo, queda como antes
 * («0,5 ml · inhalada · dosis única · 1 día»): nunca se inventa una frase rara.
 */
export function posology(item: PosologyItem): string {
  const dose = trimDot(tidyText(item.dose));
  const split = splitRoute(item.route);
  const base = tidyText(split.base);
  const site = tidyText(split.site);
  const b = normRx(base);
  const frequency = trimDot(tidyText(item.frequency));
  const duration = trimDot(tidyText(item.duration));
  const ownVerb = OWN_VERB.test(normRx(dose));
  const verb = VERB[b];
  if (!ownVerb && !verb) {
    return [
      dose,
      tidyText(item.route).toLocaleLowerCase('es'),
      frequency.toLocaleLowerCase('es'),
      duration,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const doseText = normRx(dose) === 'capa fina' ? 'una capa fina' : lowerFirst(dose);
  // Un collar se coloca; un sobre se da mezclado en la comida
  const d = normRx(dose);
  const verbFor = /\bcollar/.test(d) ? 'Colocar' : verb;
  const start = ownVerb ? upperFirst(dose) : `${verbFor} ${doseText}`;
  const where = site ? ` ${normRx(site).startsWith('en ') ? site : `en ${site}`}` : '';
  const mixed = b === 'oral' && /\b(sobres?|polvo)\b/.test(d);
  const via = mixed
    ? ' mezclado en la comida'
    : base && !NO_VIA.has(b) && !ownVerb
      ? ` por vía ${base.toLocaleLowerCase('es')}`
      : '';
  const continuous = normRx(duration).startsWith('uso continuo');
  const span =
    !duration || continuous
      ? ''
      : /^(por|durante|hasta)\b/.test(normRx(duration))
        ? `, ${duration}`
        : `, por ${duration}`;
  let text = `${start}${where}${via}${frequency ? `, ${lowerFirst(frequency)}` : ''}${span}.`;
  if (continuous) text += ' Uso continuo: no suspender sin indicación del veterinario.';
  if (EXTERNAL.has(b)) text += ' Uso externo.';
  return text;
}

/** La dosis pide unidades contables (tabletas): se puede calcular cuánto entregar */
export function dosesCountable(info: RxKindInfo | null, dose: string): boolean {
  if (info)
    return (
      info.countable || (info.kind === 'oral' && /tablet|comprim|capsul|pastill/.test(normRx(dose)))
    );
  return /tablet|comprim|capsul|pastill/.test(normRx(dose));
}
