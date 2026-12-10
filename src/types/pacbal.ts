export type CourseLevel = 'I5' | '1r' | '2n';
export type LineId = 'A' | 'B' | 'C';
export type GroupCount = 0 | 1 | 2 | 3;
export type TrimesterId = 'T1' | 'T3';
export type RiskTier = 'N' | 'PR' | 'R';

export interface BaremThreshold {
  /** Minimum score for Normatiu (N). Scores >= normMin are N. */
  normMin: number;
  /** Minimum score for Petit Risc / Intervenció Addicional (PR). Scores between prMin and normMin-1 are PR; < prMin are R. */
  prMin: number;
  /** Maximum reference score (for charts & hints). */
  maxScore: number;
}

export interface MetricDefinition {
  key: string;
  shortLabel: string;
  fullLabel: string;
  description: string;
}

export type BaremMap = Record<CourseLevel, Record<TrimesterId, Record<string, BaremThreshold>>>;

export interface StudentEntry {
  id: string;
  number: number;
  name: string;
  scores: Record<string, number | null>;
  notes?: string;
}

export interface AssessmentSheet {
  id: string;
  ownerId: string;
  academicYear: string; // e.g., "2025-2026"
  schoolName: string;
  course: CourseLevel;
  line: LineId;
  trimester: TrimesterId;
  assessmentDate: string; // YYYY-MM-DD
  students: StudentEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolLinesConfig {
  schoolName: string;
  defaultLinesMode: '1' | '2' | '3' | 'custom';
  p5Lines: GroupCount;
  r1Lines: GroupCount;
  r2Lines: GroupCount;
}

export interface CenterRecord extends SchoolLinesConfig {
  centreId: string;
  coordinatorId: string;
  coordinatorEmail: string;
  schoolEmail: string;
  inviteSentAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MetricSummary {
  key: string;
  shortLabel: string;
  fullLabel: string;
  countEvaluated: number;
  mean: number | null;
  stdDev: number | null;
  counts: Record<RiskTier, number>;
  percentages: Record<RiskTier, number>;
  threshold: BaremThreshold;
}

export interface SheetSummary {
  totalStudentsWithData: number;
  metrics: MetricSummary[];
  overallCounts: Record<RiskTier, number>;
  overallPercentages: Record<RiskTier, number>;
}
