import React, { useMemo, useState } from 'react';
import {
  AssessmentSheet,
  BaremMap,
  CourseLevel,
  GroupCount,
  LineId,
  SchoolLinesConfig,
  TrimesterId,
} from '../types/pacbal';
import {
  COURSE_LABELS,
  COURSE_TRIMESTER_METRICS,
  getLinesForCount,
  METRIC_DEFINITIONS,
  TRIMESTER_LABELS,
  TRIMESTER_SHORT,
} from '../data/pacbalBarems';
import { combineSheetsStudents, computeSheetSummary } from '../utils/pacbalStats';
import {
  GroupedBarItem,
  GroupedComparisonBarChart,
  GroupedSeries,
  MultiLineTrendChart,
  StackedBarDatum,
  StackedDistributionChart,
  TrendPoint,
} from './charts/SvgCharts';

interface InterannualComparisonProps {
  sheets: AssessmentSheet[];
  availableYears: string[];
  selectedCourse: CourseLevel | 'ALL';
  selectedLine: LineId | 'ALL';
  selectedTrimester: TrimesterId;
  schoolConfig: SchoolLinesConfig;
  barems: BaremMap;
}

const YEAR_PALETTE = ['#64748B', '#0284C7', '#0F172A', '#059669'];
const INDICATOR_PALETTE: Record<string, string> = {
  SF: '#0284C7',
  PA: '#7C3AED',
  LPSS: '#059669',
  LPAS: '#D97706',
  FLO: '#DC2626',
  VOC: '#0D9488',
  CL: '#4F46E5',
};

export const InterannualComparison: React.FC<InterannualComparisonProps> = ({
  sheets,
  availableYears,
  selectedCourse,
  selectedLine,
  selectedTrimester,
  schoolConfig,
  barems,
}) => {
  const [mode, setMode] = useState<'level' | 'cohort'>('level');
  const [selectedYears, setSelectedYears] = useState<string[]>(() =>
    availableYears.slice(-3)
  );
  const [cohortStartYear, setCohortStartYear] = useState<string>(availableYears[0] || '2023-2024');

  const getCourseLineCount = (course: CourseLevel): GroupCount => {
    if (course === 'I5') return schoolConfig.p5Lines;
    if (course === '1r') return schoolConfig.r1Lines;
    return schoolConfig.r2Lines;
  };

  const enabledCourses = useMemo(
    () => (['I5', '1r', '2n'] as CourseLevel[]).filter((c) => getCourseLineCount(c) > 0),
    [schoolConfig]
  );

  const effectiveCourse: CourseLevel =
    selectedCourse === 'ALL' || getCourseLineCount(selectedCourse) === 0
      ? enabledCourses[0] || 'I5'
      : selectedCourse;
  const effectiveTrimester: TrimesterId = selectedTrimester;

  const toggleYear = (yr: string) => {
    setSelectedYears((prev) => {
      if (prev.includes(yr)) {
        if (prev.length <= 1) return prev;
        return prev.filter((y) => y !== yr);
      }
      return [...prev, yr].sort();
    });
  };

  // Cohort progression steps across enabled courses
  const cohortSteps = useMemo(() => {
    const startIdx = availableYears.indexOf(cohortStartYear);
    const courses: CourseLevel[] = enabledCourses.length > 0 ? enabledCourses : ['I5', '1r', '2n'];
    return courses
      .map((course, idx) => {
        const year = availableYears[startIdx + idx];
        if (!year) return null;
        return { course, year, label: `${course} (${year})` };
      })
      .filter((x): x is { course: CourseLevel; year: string; label: string } => x !== null);
  }, [availableYears, cohortStartYear, enabledCourses]);

  // Compute summary per slice
  const slices = useMemo(() => {
    if (mode === 'level') {
      const sortedYears = [...selectedYears].sort();
      const allowedLines = getLinesForCount(getCourseLineCount(effectiveCourse));
      return sortedYears.map((yr) => {
        const matching = sheets.filter(
          (s) =>
            s.academicYear === yr &&
            s.course === effectiveCourse &&
            s.trimester === effectiveTrimester &&
            allowedLines.includes(s.line) &&
            (selectedLine === 'ALL' || s.line === selectedLine)
        );
        const students = combineSheetsStudents(matching);
        const summary = computeSheetSummary(students, effectiveCourse, effectiveTrimester, barems);
        return {
          key: yr,
          label: yr,
          course: effectiveCourse,
          summary,
        };
      });
    }

    return cohortSteps.map((step) => {
      const allowedLines = getLinesForCount(getCourseLineCount(step.course));
      const matching = sheets.filter(
        (s) =>
          s.academicYear === step.year &&
          s.course === step.course &&
          s.trimester === effectiveTrimester &&
          allowedLines.includes(s.line) &&
          (selectedLine === 'ALL' || s.line === selectedLine)
      );
      const students = combineSheetsStudents(matching);
      const summary = computeSheetSummary(students, step.course, effectiveTrimester, barems);
      return {
        key: step.label,
        label: step.label,
        course: step.course,
        summary,
      };
    });
  }, [mode, selectedYears, cohortSteps, sheets, effectiveCourse, effectiveTrimester, selectedLine, barems, schoolConfig]);

  // Relevant metric keys for the comparison
  const activeMetricKeys = useMemo(() => {
    if (mode === 'level') {
      return COURSE_TRIMESTER_METRICS[effectiveCourse][effectiveTrimester];
    }
    const allCohortKeys = new Set<string>();
    cohortSteps.forEach((step) => {
      COURSE_TRIMESTER_METRICS[step.course][effectiveTrimester].forEach((k) => allCohortKeys.add(k));
    });
    return Array.from(allCohortKeys);
  }, [mode, effectiveCourse, effectiveTrimester, cohortSteps]);

  // Chart 1: Interannual PACBAL Indicators Grouped Bar Chart
  const { groupedItems, groupedSeries, groupedMaxY } = useMemo(() => {
    const series: GroupedSeries[] = slices.map((sl, idx) => ({
      key: sl.key,
      label: sl.label,
      color: YEAR_PALETTE[idx % YEAR_PALETTE.length],
    }));

    if (mode === 'cohort') {
      const items: GroupedBarItem[] = activeMetricKeys.map((k) => {
        const values: Record<string, number | null> = {};
        slices.forEach((sl) => {
          const m = sl.summary.metrics.find((x) => x.key === k);
          values[sl.key] = m && m.countEvaluated > 0 ? m.percentages.N : null;
        });
        return {
          category: METRIC_DEFINITIONS[k].shortLabel,
          sublabel: METRIC_DEFINITIONS[k].fullLabel.split(' ').slice(0, 2).join(' '),
          values,
        };
      });
      return { groupedItems: items, groupedSeries: series, groupedMaxY: 100 };
    }

    let maxVal = 20;
    activeMetricKeys.forEach((k) => {
      const mMax = barems[effectiveCourse][effectiveTrimester][k]?.maxScore ?? 50;
      if (mMax > maxVal) maxVal = mMax;
    });

    const items: GroupedBarItem[] = activeMetricKeys.map((k) => {
      const values: Record<string, number | null> = {};
      slices.forEach((sl) => {
        const m = sl.summary.metrics.find((x) => x.key === k);
        values[sl.key] = m?.mean ?? null;
      });
      return {
        category: METRIC_DEFINITIONS[k].shortLabel,
        sublabel: `Norm. >= ${barems[effectiveCourse][effectiveTrimester][k]?.normMin ?? '-'}`,
        values,
        normTarget: barems[effectiveCourse][effectiveTrimester][k]?.normMin,
      };
    });

    return { groupedItems: items, groupedSeries: series, groupedMaxY: maxVal };
  }, [slices, activeMetricKeys, mode, barems, effectiveCourse, effectiveTrimester]);

  // Chart 2: % Normatiu trend across years
  const normTrendPoints: TrendPoint[] = useMemo(() => {
    return slices.map((sl) => {
      const values: Record<string, number | null> = {
        GLOBAL: sl.summary.totalStudentsWithData > 0 ? sl.summary.overallPercentages.N : null,
      };
      activeMetricKeys.forEach((k) => {
        const m = sl.summary.metrics.find((x) => x.key === k);
        values[k] = m && m.countEvaluated > 0 ? m.percentages.N : null;
      });
      return {
        xLabel: sl.label,
        values,
      };
    });
  }, [slices, activeMetricKeys]);

  const trendSeries = useMemo(
    () => [
      { key: 'GLOBAL', label: 'Global (% N)', color: '#0F172A' },
      ...activeMetricKeys.map((k) => ({
        key: k,
        label: `${METRIC_DEFINITIONS[k].shortLabel} (% N)`,
        color: INDICATOR_PALETTE[k] || '#0284C7',
      })),
    ],
    [activeMetricKeys]
  );

  // Chart 3: Stacked Support Distribution per year/cohort
  const stackedByYear: StackedBarDatum[] = useMemo(() => {
    return slices.map((sl) => ({
      label: sl.label,
      sublabel: `${sl.summary.totalStudentsWithData} alumnes`,
      nPct: sl.summary.overallPercentages.N,
      prPct: sl.summary.overallPercentages.PR,
      rPct: sl.summary.overallPercentages.R,
      nCount: sl.summary.overallCounts.N,
      prCount: sl.summary.overallCounts.PR,
      rCount: sl.summary.overallCounts.R,
      total: sl.summary.totalStudentsWithData,
    }));
  }, [slices]);

  return (
    <div className="space-y-6">
      {/* Mode & Year Selection Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Comparativa interanual i evolució</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Analitza l’evolució dels indicadors PACBAL entre cursos acadèmics ({TRIMESTER_LABELS[effectiveTrimester]})
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('level')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'level' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mateix curs entre anys
            </button>
            <button
              type="button"
              onClick={() => setMode('cohort')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'cohort' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cohort longitudinal ({enabledCourses.join(' → ')})
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          {mode === 'level' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-600 mr-2">Cursos acadèmics a comparar:</span>
              {availableYears.map((yr) => {
                const active = selectedYears.includes(yr);
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => toggleYear(yr)}
                    className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-600">Any d’inici de la cohort:</span>
              <select
                value={cohortStartYear}
                onChange={(e) => setCohortStartYear(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white text-slate-900"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} ({enabledCourses[0] || 'I5'})
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">
                Trajecte: {cohortSteps.map((s) => s.label).join(' → ')}
              </span>
            </div>
          )}

          <div className="text-xs text-slate-500">
            {mode === 'level' ? `${COURSE_LABELS[effectiveCourse]} · ` : ''}
            {selectedLine === 'ALL' ? 'Tots els grups actius' : `Línia ${selectedLine}`} ·{' '}
            {TRIMESTER_SHORT[effectiveTrimester]}
          </div>
        </div>
      </div>

      {/* Interannual Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GroupedComparisonBarChart
          chartId="chart-interannual-pacbal"
          title="Comparativa interanual d’indicadors PACBAL"
          subtitle={
            mode === 'level'
              ? `Mitjana obtinguda a ${COURSE_LABELS[effectiveCourse]} segons curs acadèmic`
              : `Percentatge normatiu (% N) de la mateixa cohort (${enabledCourses.join(' → ')})`
          }
          items={groupedItems}
          series={groupedSeries}
          maxY={groupedMaxY}
          unitLabel={mode === 'cohort' ? '%' : ''}
        />

        <MultiLineTrendChart
          chartId="chart-interannual-normatiu-trend"
          title="Evolució del % Normatiu (N) interanual"
          subtitle="Percentatge d'alumnat en nivell normatiu per indicador PACBAL i global"
          points={normTrendPoints}
          series={trendSeries}
          maxY={100}
          unitLabel="%"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <StackedDistributionChart
          chartId="chart-interannual-tiers"
          title="Nivells de suport global entre cursos acadèmics"
          subtitle="Comparativa del percentatge de Normatiu, Intervenció addicional i Substancial"
          data={stackedByYear}
          height={270}
        />

        {/* Interannual Delta Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Taula comparativa interanual</h3>
          <p className="text-xs text-slate-500 mb-4">
            Resum numèric de mitjanes per indicador PACBAL i percentatges de recomanació per any
          </p>

          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Període</th>
                <th className="py-2 px-2 text-right font-semibold">Al.</th>
                {activeMetricKeys.map((k) => (
                  <th key={k} className="py-2 px-2 text-right font-semibold">
                    {METRIC_DEFINITIONS[k].shortLabel}
                  </th>
                ))}
                <th className="py-2 px-2 text-right font-semibold text-emerald-700">% N</th>
                <th className="py-2 px-2 text-right font-semibold text-amber-700">% PR</th>
                <th className="py-2 pl-2 text-right font-semibold text-rose-700">% R</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {slices.map((sl) => {
                const getMean = (k: string) => {
                  const m = sl.summary.metrics.find((x) => x.key === k);
                  return m?.mean !== null && m?.mean !== undefined ? m.mean.toFixed(1) : '—';
                };
                return (
                  <tr key={sl.key} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-sans font-semibold text-slate-900">{sl.label}</td>
                    <td className="py-2.5 px-2 text-right text-slate-600">{sl.summary.totalStudentsWithData}</td>
                    {activeMetricKeys.map((k) => (
                      <td key={k} className="py-2.5 px-2 text-right text-slate-800">
                        {getMean(k)}
                      </td>
                    ))}
                    <td className="py-2.5 px-2 text-right font-semibold text-emerald-700">
                      {sl.summary.totalStudentsWithData > 0 ? `${sl.summary.overallPercentages.N.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-amber-700">
                      {sl.summary.totalStudentsWithData > 0 ? `${sl.summary.overallPercentages.PR.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-rose-700">
                      {sl.summary.totalStudentsWithData > 0 ? `${sl.summary.overallPercentages.R.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
