import { BaremMap, CourseLevel, GroupCount, LineId, MetricDefinition, TrimesterId } from '../types/pacbal';

export const COURSE_LABELS: Record<CourseLevel, string> = {
  I5: 'I5 · Educació Infantil',
  '1r': '1r · Cicle Inicial',
  '2n': '2n · Cicle Inicial',
};

export const TRIMESTER_LABELS: Record<TrimesterId, string> = {
  T1: '1r Trimestre (Inici de curs)',
  T3: '3r Trimestre (Final de curs)',
};

export const TRIMESTER_SHORT: Record<TrimesterId, string> = {
  T1: '1r Trim.',
  T3: '3r Trim.',
};

export const TRIMESTER_IDS: TrimesterId[] = ['T1', 'T3'];

export const ALL_LINES: LineId[] = ['A', 'B', 'C'];

export function getLinesForCount(count: GroupCount): LineId[] {
  return ALL_LINES.slice(0, count);
}

export const METRIC_DEFINITIONS: Record<string, MetricDefinition> = {
  SF: {
    key: 'SF',
    shortLabel: 'S.F.',
    fullLabel: 'Segmentació Fonèmica',
    description: 'Capacitat de segmentar paraules en els seus fonemes individuals.',
  },
  PA: {
    key: 'PA',
    shortLabel: 'P.A.',
    fullLabel: 'Principi Alfabètic',
    description: 'Reconeixement de grafemes i associació grafema-fonema.',
  },
  LPSS: {
    key: 'LPSS',
    shortLabel: 'L.P.S.S.',
    fullLabel: 'Lectura de Paraules Sense Sentit',
    description: 'Descodificació fonològica de pseudoparaules.',
  },
  LPAS: {
    key: 'LPAS',
    shortLabel: 'L.P.A.S.',
    fullLabel: 'Lectura de Paraules Amb Sentit',
    description: 'Lectura precisa i àgil de paraules reals familiars.',
  },
  FLO: {
    key: 'FLO',
    shortLabel: 'F.L.O.',
    fullLabel: 'Fluïdesa en Lectura Oral',
    description: 'Paraules llegides correctament per minut en veu alta.',
  },
  VOC: {
    key: 'VOC',
    shortLabel: 'Voc.',
    fullLabel: 'Vocabulari',
    description: 'Coneixement lèxic i comprensió del significat de paraules.',
  },
  CL: {
    key: 'CL',
    shortLabel: 'C.L.',
    fullLabel: 'Comprensió Lectora',
    description: 'Comprensió global dels textos llegits.',
  },
};

export const COURSE_TRIMESTER_METRICS: Record<CourseLevel, Record<TrimesterId, string[]>> = {
  I5: {
    T1: ['SF', 'PA'],
    T3: ['SF', 'PA', 'LPSS', 'LPAS'],
  },
  '1r': {
    T1: ['SF', 'PA', 'LPSS', 'LPAS', 'FLO', 'CL'],
    T3: ['LPSS', 'LPAS', 'FLO', 'VOC', 'CL'],
  },
  '2n': {
    T1: ['LPSS', 'LPAS', 'FLO', 'VOC', 'CL'],
    T3: ['LPSS', 'LPAS', 'FLO', 'VOC', 'CL'],
  },
};

/**
 * Barems oficials PACBAL (1r i 3r Trimestre):
 * - I5 T1 i I5 T3 coincideixen exactament amb el full de càlcul adjuntat:
 *   I5 T1: SF (R=0, PR=1..13, N>=14), PA (R<=4, PR=5..18, N>=19)
 *   I5 T3: SF (R<=15, PR=16..36, N>=37), PA (R<=18, PR=19..28, N>=29), LPSS (R<=23, PR=24..39, N>=40), LPAS (R<=3, PR=4..10, N>=11)
 * - 1r i 2n fan servir barems progressius editables a Configuració de Barems.
 */
export const DEFAULT_BAREMS: BaremMap = {
  I5: {
    T1: {
      SF: { prMin: 1, normMin: 14, maxScore: 45 },
      PA: { prMin: 5, normMin: 19, maxScore: 35 },
    },
    T3: {
      SF: { prMin: 16, normMin: 37, maxScore: 60 },
      PA: { prMin: 19, normMin: 29, maxScore: 45 },
      LPSS: { prMin: 24, normMin: 40, maxScore: 60 },
      LPAS: { prMin: 4, normMin: 11, maxScore: 25 },
    },
  },
  '1r': {
    T1: {
      SF: { prMin: 16, normMin: 37, maxScore: 60 },
      PA: { prMin: 19, normMin: 29, maxScore: 45 },
      LPSS: { prMin: 24, normMin: 40, maxScore: 65 },
      LPAS: { prMin: 4, normMin: 11, maxScore: 30 },
      FLO: { prMin: 16, normMin: 29, maxScore: 60 },
      CL: { prMin: 5, normMin: 8, maxScore: 15 },
    },
    T3: {
      LPSS: { prMin: 34, normMin: 50, maxScore: 75 },
      LPAS: { prMin: 13, normMin: 25, maxScore: 45 },
      FLO: { prMin: 33, normMin: 55, maxScore: 95 },
      VOC: { prMin: 12, normMin: 20, maxScore: 32 },
      CL: { prMin: 8, normMin: 12, maxScore: 18 },
    },
  },
  '2n': {
    T1: {
      LPSS: { prMin: 34, normMin: 50, maxScore: 75 },
      LPAS: { prMin: 13, normMin: 25, maxScore: 45 },
      FLO: { prMin: 36, normMin: 59, maxScore: 100 },
      VOC: { prMin: 13, normMin: 21, maxScore: 35 },
      CL: { prMin: 8, normMin: 12, maxScore: 18 },
    },
    T3: {
      LPSS: { prMin: 45, normMin: 61, maxScore: 85 },
      LPAS: { prMin: 25, normMin: 41, maxScore: 65 },
      FLO: { prMin: 56, normMin: 87, maxScore: 130 },
      VOC: { prMin: 17, normMin: 27, maxScore: 40 },
      CL: { prMin: 10, normMin: 15, maxScore: 22 },
    },
  },
};

export const ACADEMIC_YEARS = ['2023-2024', '2024-2025', '2025-2026', '2026-2027'];

export const TIER_LABELS: Record<'N' | 'PR' | 'R', { short: string; full: string; recommendation: string }> = {
  N: {
    short: 'N',
    full: 'Normatiu',
    recommendation: 'Normatiu nivell curs',
  },
  PR: {
    short: 'PR',
    full: 'Petit Risc',
    recommendation: 'Intervenció addicional',
  },
  R: {
    short: 'R',
    full: 'Risc Alt',
    recommendation: 'Intervenció substancial',
  },
};
