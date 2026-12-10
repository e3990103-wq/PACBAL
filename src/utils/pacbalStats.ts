import {
  AssessmentSheet,
  BaremMap,
  BaremThreshold,
  CourseLevel,
  MetricSummary,
  RiskTier,
  SheetSummary,
  StudentEntry,
  TrimesterId,
} from '../types/pacbal';
import { COURSE_TRIMESTER_METRICS, DEFAULT_BAREMS, METRIC_DEFINITIONS } from '../data/pacbalBarems';

export function classifyScore(score: number | null | undefined, threshold: BaremThreshold): RiskTier | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  if (score >= threshold.normMin) return 'N';
  if (score >= threshold.prMin) return 'PR';
  return 'R';
}

export function formatThresholdRange(threshold: BaremThreshold): { r: string; pr: string; n: string } {
  const rLabel = threshold.prMin <= 1 ? '= 0' : `<= ${threshold.prMin - 1}`;
  const prLabel = `de ${threshold.prMin} a ${threshold.normMin - 1}`;
  const nLabel = `>= ${threshold.normMin}`;
  return { r: rLabel, pr: prLabel, n: nLabel };
}

export function classifyStudentOverall(
  student: StudentEntry,
  course: CourseLevel,
  trimester: TrimesterId,
  barems: BaremMap = DEFAULT_BAREMS
): RiskTier | null {
  const metricKeys = COURSE_TRIMESTER_METRICS[course][trimester];
  const courseBarems = barems[course]?.[trimester] ?? DEFAULT_BAREMS[course][trimester];

  const tiers: RiskTier[] = [];
  for (const key of metricKeys) {
    const threshold = courseBarems[key];
    if (!threshold) continue;
    const t = classifyScore(student.scores[key], threshold);
    if (t) tiers.push(t);
  }

  if (tiers.length === 0) return null;
  if (tiers.includes('R')) return 'R';
  if (tiers.includes('PR')) return 'PR';
  return 'N';
}

export function computeMean(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return sum / values.length;
}

export function computeSampleStdDev(values: number[]): number | null {
  if (values.length < 2) return values.length === 1 ? 0 : null;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function computeSheetSummary(
  students: StudentEntry[],
  course: CourseLevel,
  trimester: TrimesterId,
  barems: BaremMap = DEFAULT_BAREMS
): SheetSummary {
  const metricKeys = COURSE_TRIMESTER_METRICS[course][trimester];
  const courseBarems = barems[course]?.[trimester] ?? DEFAULT_BAREMS[course][trimester];

  const metrics: MetricSummary[] = metricKeys.map((key) => {
    const def = METRIC_DEFINITIONS[key];
    const threshold = courseBarems[key] ?? { prMin: 4, normMin: 7, maxScore: 10 };
    const values: number[] = [];
    const counts: Record<RiskTier, number> = { N: 0, PR: 0, R: 0 };

    for (const s of students) {
      const val = s.scores[key];
      if (val !== null && val !== undefined && !Number.isNaN(val)) {
        values.push(val);
        const tier = classifyScore(val, threshold);
        if (tier) counts[tier] += 1;
      }
    }

    const total = values.length;
    const percentages: Record<RiskTier, number> = {
      N: total > 0 ? (counts.N / total) * 100 : 0,
      PR: total > 0 ? (counts.PR / total) * 100 : 0,
      R: total > 0 ? (counts.R / total) * 100 : 0,
    };

    return {
      key,
      shortLabel: def.shortLabel,
      fullLabel: def.fullLabel,
      countEvaluated: total,
      mean: computeMean(values),
      stdDev: computeSampleStdDev(values),
      counts,
      percentages,
      threshold,
    };
  });

  const overallCounts: Record<RiskTier, number> = { N: 0, PR: 0, R: 0 };
  let totalStudentsWithData = 0;

  for (const s of students) {
    const tier = classifyStudentOverall(s, course, trimester, barems);
    if (tier) {
      totalStudentsWithData += 1;
      overallCounts[tier] += 1;
    }
  }

  const overallPercentages: Record<RiskTier, number> = {
    N: totalStudentsWithData > 0 ? (overallCounts.N / totalStudentsWithData) * 100 : 0,
    PR: totalStudentsWithData > 0 ? (overallCounts.PR / totalStudentsWithData) * 100 : 0,
    R: totalStudentsWithData > 0 ? (overallCounts.R / totalStudentsWithData) * 100 : 0,
  };

  return {
    totalStudentsWithData,
    metrics,
    overallCounts,
    overallPercentages,
  };
}

export function combineSheetsStudents(sheets: AssessmentSheet[]): StudentEntry[] {
  const combined: StudentEntry[] = [];
  let idx = 1;
  for (const sheet of sheets) {
    for (const s of sheet.students) {
      const hasAnyScore = Object.values(s.scores).some((v) => v !== null && v !== undefined && !Number.isNaN(v));
      if (hasAnyScore || s.name.trim() !== '') {
        combined.push({
          ...s,
          id: `${sheet.id}_${s.id}`,
          number: idx++,
        });
      }
    }
  }
  return combined;
}

export function createEmptyStudents(count = 25): StudentEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `stu_${i + 1}`,
    number: i + 1,
    name: '',
    scores: {},
  }));
}
