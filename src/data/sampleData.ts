import { AssessmentSheet, CourseLevel, LineId, StudentEntry, TrimesterId } from '../types/pacbal';
import { COURSE_TRIMESTER_METRICS, DEFAULT_BAREMS } from './pacbalBarems';

const CATALAN_NAMES = [
  'Abril M.', 'Arnau P.', 'Berta G.', 'Biel S.', 'Carla R.',
  'Dídac V.', 'Emma L.', 'Èric F.', 'Gala C.', 'Guillem T.',
  'Hugo N.', 'Ivet B.', 'Jan D.', 'Júlia A.', 'Laia K.',
  'Lluc H.', 'Martina J.', 'Mateu O.', 'Mia Q.', 'Nil E.',
  'Noa Z.', 'Ona W.', 'Pol I.', 'Queralt U.', 'Roc Y.',
];

// Deterministic pseudo-random generator so sample data is stable and reproducible
function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateStudentsForSheet(
  yearIndex: number,
  course: CourseLevel,
  line: LineId,
  trimester: TrimesterId,
  count = 22
): StudentEntry[] {
  const seedBase =
    yearIndex * 1000 +
    (course === 'I5' ? 100 : course === '1r' ? 200 : 300) +
    (line === 'A' ? 10 : line === 'B' ? 20 : 30) +
    (trimester === 'T1' ? 1 : 3);
  const rand = seeded(seedBase);
  const metricKeys = COURSE_TRIMESTER_METRICS[course][trimester];
  const thresholds = DEFAULT_BAREMS[course][trimester];

  const lineAdjustment = line === 'A' ? 0.02 : line === 'B' ? -0.02 : 0.0;
  const cohortQualityBoost = yearIndex * 0.08 + (trimester === 'T3' ? 0.06 : 0) + lineAdjustment;

  return Array.from({ length: count }, (_, idx) => {
    const ability = Math.min(1, Math.max(0, rand() * 0.85 + cohortQualityBoost + (rand() > 0.8 ? 0.12 : 0)));
    const scores: Record<string, number> = {};

    for (const key of metricKeys) {
      const t = thresholds[key];
      if (!t) continue;
      const noise = (rand() - 0.5) * 0.25;
      const factor = Math.min(1, Math.max(0, ability + noise));

      let val: number;
      if (factor > 0.42) {
        val = Math.round(t.normMin + (t.maxScore - t.normMin) * ((factor - 0.42) / 0.58));
      } else if (factor > 0.18) {
        val = Math.round(t.prMin + (t.normMin - 1 - t.prMin) * ((factor - 0.18) / 0.24));
      } else {
        val = Math.max(0, Math.round((t.prMin - 1) * (factor / 0.18)));
      }
      scores[key] = Math.min(t.maxScore, Math.max(0, val));
    }

    const offset = line === 'B' ? 3 : line === 'C' ? 7 : 0;
    return {
      id: `stu_${idx + 1}`,
      number: idx + 1,
      name: CATALAN_NAMES[(idx + offset) % CATALAN_NAMES.length],
      scores,
    };
  });
}

export function createSampleDataset(schoolName = 'Escola Sant Jordi'): AssessmentSheet[] {
  const years = ['2023-2024', '2024-2025', '2025-2026'];
  const courses: CourseLevel[] = ['I5', '1r', '2n'];
  const lines: LineId[] = ['A', 'B', 'C'];
  const trimesters: TrimesterId[] = ['T1', 'T3'];

  const sheets: AssessmentSheet[] = [];

  years.forEach((year, yIdx) => {
    const startYear = Number(year.split('-')[0]);
    courses.forEach((course) => {
      lines.forEach((line) => {
        trimesters.forEach((trimester) => {
          const monthDay = trimester === 'T1' ? `${startYear}-10-18` : `${startYear + 1}-05-28`;
          sheets.push({
            id: `local_${year}_${course}_${line}_${trimester}`,
            ownerId: 'local_demo',
            academicYear: year,
            schoolName,
            course,
            line,
            trimester,
            assessmentDate: monthDay,
            students: generateStudentsForSheet(yIdx, course, line, trimester, 22),
          });
        });
      });
    });
  });

  return sheets;
}

/**
 * Compact starter pack (9 sheets <= 10 docs limit) for seeding into Firestore on explicit user action.
 */
export function createStarterFirestoreSeed(schoolName = 'Escola Sant Jordi'): AssessmentSheet[] {
  const full = createSampleDataset(schoolName);
  const picks = [
    '2023-2024_I5_A_T3',
    '2024-2025_I5_A_T3',
    '2025-2026_I5_A_T1',
    '2025-2026_I5_A_T3',
    '2023-2024_1r_A_T3',
    '2024-2025_1r_A_T3',
    '2025-2026_1r_A_T3',
    '2024-2025_2n_A_T3',
    '2025-2026_2n_A_T3',
  ];
  return full.filter((s) => picks.includes(`${s.academicYear}_${s.course}_${s.line}_${s.trimester}`));
}
