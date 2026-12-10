import React, { useMemo } from 'react';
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
  TRIMESTER_IDS,
  TRIMESTER_LABELS,
  TRIMESTER_SHORT,
} from '../data/pacbalBarems';
import { combineSheetsStudents, computeSheetSummary } from '../utils/pacbalStats';
import {
  GroupedBarItem,
  GroupedComparisonBarChart,
  GroupedSeries,
  IndicatorColumnsChart,
  MultiLineTrendChart,
  StackedBarDatum,
  StackedDistributionChart,
  TrendPoint,
} from './charts/SvgCharts';

interface ChartsDashboardProps {
  sheets: AssessmentSheet[];
  academicYear: string;
  selectedCourse: CourseLevel | 'ALL';
  selectedLine: LineId | 'ALL';
  selectedTrimester: TrimesterId;
  schoolConfig: SchoolLinesConfig;
  barems: BaremMap;
  idPrefix?: string;
}

const INDICATOR_PALETTE: Record<string, string> = {
  SF: '#0284C7',
  PA: '#7C3AED',
  LPSS: '#059669',
  LPAS: '#D97706',
  FLO: '#DC2626',
  VOC: '#0F172A',
  CL: '#0D9488',
};

const LINE_COLORS: Record<LineId, string> = {
  A: '#0284C7',
  B: '#475569',
  C: '#059669',
};

export const ChartsDashboard: React.FC<ChartsDashboardProps> = ({
  sheets,
  academicYear,
  selectedCourse,
  selectedLine,
  selectedTrimester,
  schoolConfig,
  barems,
  idPrefix = '',
}) => {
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

  const yearSheets = useMemo(
    () => sheets.filter((s) => s.academicYear === academicYear),
    [sheets, academicYear]
  );

  // Active filtered sheets for main summary & individual indicator charts
  const activeSheets = useMemo(() => {
    const allowedLines = getLinesForCount(getCourseLineCount(effectiveCourse));
    return yearSheets.filter((s) => {
      if (s.course !== effectiveCourse) return false;
      if (s.trimester !== effectiveTrimester) return false;
      if (!allowedLines.includes(s.line)) return false;
      if (selectedLine !== 'ALL' && s.line !== selectedLine) return false;
      return true;
    });
  }, [yearSheets, effectiveCourse, effectiveTrimester, selectedLine, schoolConfig]);

  const combinedStudents = useMemo(() => combineSheetsStudents(activeSheets), [activeSheets]);

  const mainSummary = useMemo(
    () => computeSheetSummary(combinedStudents, effectiveCourse, effectiveTrimester, barems),
    [combinedStudents, effectiveCourse, effectiveTrimester, barems]
  );

  // Grouped PACBAL Mean Comparison Chart (Lines A/B/C, or enabled courses when ALL)
  const { groupedItems, groupedSeries, groupedMaxY, groupedSubtitle } = useMemo(() => {
    if (selectedCourse === 'ALL' && enabledCourses.length > 0) {
      const courseColors: Record<CourseLevel, string> = {
        I5: '#0284C7',
        '1r': '#0F172A',
        '2n': '#059669',
      };
      const sharedKeys = Array.from(
        new Set(enabledCourses.flatMap((c) => COURSE_TRIMESTER_METRICS[c][effectiveTrimester]))
      );
      const series: GroupedSeries[] = enabledCourses.map((c) => ({
        key: c,
        label: `${c} (% N)`,
        color: courseColors[c],
      }));
      const items: GroupedBarItem[] = sharedKeys.map((metricKey) => {
        const values: Record<string, number | null> = {};
        enabledCourses.forEach((c) => {
          const allowedLines = getLinesForCount(getCourseLineCount(c));
          const matching = yearSheets.filter(
            (s) =>
              s.course === c &&
              s.trimester === effectiveTrimester &&
              allowedLines.includes(s.line) &&
              (selectedLine === 'ALL' || s.line === selectedLine)
          );
          const students = combineSheetsStudents(matching);
          const sum = computeSheetSummary(students, c, effectiveTrimester, barems);
          const m = sum.metrics.find((x) => x.key === metricKey);
          values[c] = m && m.countEvaluated > 0 ? m.percentages.N : null;
        });
        return {
          category: METRIC_DEFINITIONS[metricKey].shortLabel,
          sublabel: METRIC_DEFINITIONS[metricKey].fullLabel.split(' ').slice(0, 2).join(' '),
          values,
        };
      });
      return {
        groupedItems: items,
        groupedSeries: series,
        groupedMaxY: 100,
        groupedSubtitle: `Percentatge de nivell normatiu (% N) per indicador entre ${enabledCourses.join(', ')} (${TRIMESTER_LABELS[effectiveTrimester]})`,
      };
    }

    const metricKeys = COURSE_TRIMESTER_METRICS[effectiveCourse][effectiveTrimester];
    const lineCount = getCourseLineCount(effectiveCourse);
    const activeLines = getLinesForCount(lineCount);

    let maxVal = 10;
    metricKeys.forEach((k) => {
      const mMax = barems[effectiveCourse][effectiveTrimester][k]?.maxScore ?? 50;
      if (mMax > maxVal) maxVal = mMax;
    });

    if (lineCount >= 2 && selectedLine === 'ALL') {
      const series: GroupedSeries[] = activeLines.map((l) => ({
        key: l,
        label: `Línia ${l} (Promig)`,
        color: LINE_COLORS[l],
      }));

      const summariesByLine = Object.fromEntries(
        activeLines.map((l) => {
          const sh = yearSheets.find(
            (s) => s.course === effectiveCourse && s.line === l && s.trimester === effectiveTrimester
          );
          return [l, sh ? computeSheetSummary(sh.students, effectiveCourse, effectiveTrimester, barems) : null];
        })
      );

      const items: GroupedBarItem[] = metricKeys.map((k) => {
        const values: Record<string, number | null> = {};
        activeLines.forEach((l) => {
          values[l] = summariesByLine[l]?.metrics.find((m) => m.key === k)?.mean ?? null;
        });
        return {
          category: METRIC_DEFINITIONS[k].shortLabel,
          sublabel: `Norm. >= ${barems[effectiveCourse][effectiveTrimester][k]?.normMin ?? '-'}`,
          values,
          normTarget: barems[effectiveCourse][effectiveTrimester][k]?.normMin,
        };
      });

      return {
        groupedItems: items,
        groupedSeries: series,
        groupedMaxY: maxVal,
        groupedSubtitle: `Comparativa de mitjanes (${activeLines.map((l) => `Línia ${l}`).join(' vs. ')}) a ${COURSE_LABELS[effectiveCourse]} (${TRIMESTER_SHORT[effectiveTrimester]})`,
      };
    }

    const singleLine = selectedLine !== 'ALL' && activeLines.includes(selectedLine) ? selectedLine : activeLines[0] || 'A';
    const activeLineLabel = lineCount === 1 ? 'Grup únic (A)' : `Línia ${singleLine}`;
    const series: GroupedSeries[] = [{ key: 'ACTIVE', label: `${activeLineLabel} (Promig)`, color: '#0284C7' }];
    const items: GroupedBarItem[] = mainSummary.metrics.map((m) => ({
      category: m.shortLabel,
      sublabel: `Norm. >= ${m.threshold.normMin}`,
      values: { ACTIVE: m.mean },
      normTarget: m.threshold.normMin,
    }));
    return {
      groupedItems: items,
      groupedSeries: series,
      groupedMaxY: maxVal,
      groupedSubtitle: `Mitjanes vs. llindar normatiu a ${COURSE_LABELS[effectiveCourse]} · ${activeLineLabel}`,
    };
  }, [selectedCourse, selectedLine, effectiveCourse, effectiveTrimester, enabledCourses, yearSheets, barems, mainSummary, schoolConfig]);

  // Trimester evolution chart across T1 -> T3 (% Normatiu per indicator of effectiveCourse)
  const { trimesterTrendPoints, trimesterSeries } = useMemo(() => {
    const allowedLines = getLinesForCount(getCourseLineCount(effectiveCourse));
    const allCourseKeys = Array.from(
      new Set([
        ...COURSE_TRIMESTER_METRICS[effectiveCourse].T1,
        ...COURSE_TRIMESTER_METRICS[effectiveCourse].T3,
      ])
    );

    const points: TrendPoint[] = TRIMESTER_IDS.map((tri) => {
      const matching = yearSheets.filter(
        (s) =>
          s.course === effectiveCourse &&
          s.trimester === tri &&
          allowedLines.includes(s.line) &&
          (selectedLine === 'ALL' || s.line === selectedLine)
      );
      const students = combineSheetsStudents(matching);
      const sum = computeSheetSummary(students, effectiveCourse, tri, barems);
      const values: Record<string, number | null> = {};
      allCourseKeys.forEach((k) => {
        const m = sum.metrics.find((x) => x.key === k);
        values[k] = m && m.countEvaluated > 0 ? m.percentages.N : null;
      });
      return {
        xLabel: TRIMESTER_SHORT[tri],
        values,
      };
    });

    const series = allCourseKeys.map((k) => ({
      key: k,
      label: `${METRIC_DEFINITIONS[k].shortLabel} (% N)`,
      color: INDICATOR_PALETTE[k] || '#0284C7',
    }));

    return { trimesterTrendPoints: points, trimesterSeries: series };
  }, [yearSheets, effectiveCourse, selectedLine, barems, schoolConfig]);

  // Overall recommendation comparison across enabled courses
  const courseSummaryStacked: StackedBarDatum[] = useMemo(() => {
    return enabledCourses.map((c) => {
      const lineCount = getCourseLineCount(c);
      const allowedLines = getLinesForCount(lineCount);
      const matching = yearSheets.filter(
        (s) =>
          s.course === c &&
          s.trimester === effectiveTrimester &&
          allowedLines.includes(s.line) &&
          (selectedLine === 'ALL' || s.line === selectedLine)
      );
      const students = combineSheetsStudents(matching);
      const sum = computeSheetSummary(students, c, effectiveTrimester, barems);
      return {
        label: c,
        sublabel: `${lineCount} ${lineCount === 1 ? 'grup' : 'grups'} · ${sum.totalStudentsWithData} al.`,
        nPct: sum.overallPercentages.N,
        prPct: sum.overallPercentages.PR,
        rPct: sum.overallPercentages.R,
        nCount: sum.overallCounts.N,
        prCount: sum.overallCounts.PR,
        rCount: sum.overallCounts.R,
        total: sum.totalStudentsWithData,
      };
    });
  }, [yearSheets, enabledCourses, effectiveTrimester, selectedLine, barems, schoolConfig]);

  const indicatorGridClass =
    mainSummary.metrics.length <= 2 || mainSummary.metrics.length === 4
      ? 'grid-cols-1 md:grid-cols-2 gap-6'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6';

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Alumnat avaluat · {effectiveCourse}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {mainSummary.totalStudentsWithData}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {TRIMESTER_SHORT[effectiveTrimester]} · {academicYear}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Normatiu nivell curs (N)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {mainSummary.overallPercentages.N.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {mainSummary.overallCounts.N} alumnes dins el barem esperat
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Intervenció addicional (PR)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {mainSummary.overallPercentages.PR.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {mainSummary.overallCounts.PR} alumnes amb risc lleuger
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Intervenció substancial (R)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {mainSummary.overallPercentages.R.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {mainSummary.overallCounts.R} alumnes amb risc elevat
          </div>
        </div>
      </div>

      {/* Individual Separate-Column Chart for EACH PACBAL Indicator */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Distribució per indicador · {COURSE_LABELS[effectiveCourse]} ({TRIMESTER_SHORT[effectiveTrimester]})
          </h2>
          <p className="text-xs text-slate-500">
            Un gràfic individual de columnes separades (Normatiu, Addicional i Substancial) per a cada indicador avaluat
          </p>
        </div>
        <div className={`grid ${indicatorGridClass}`}>
          {mainSummary.metrics.map((m) => (
            <IndicatorColumnsChart
              key={m.key}
              chartId={`${idPrefix}chart-indicator-${m.key}`}
              shortLabel={m.shortLabel}
              fullLabel={m.fullLabel}
              subtitle={`${COURSE_LABELS[effectiveCourse]} · ${TRIMESTER_SHORT[effectiveTrimester]}`}
              mean={m.mean}
              stdDev={m.stdDev}
              nPct={m.percentages.N}
              prPct={m.percentages.PR}
              rPct={m.percentages.R}
              nCount={m.counts.N}
              prCount={m.counts.PR}
              rCount={m.counts.R}
              total={m.countEvaluated}
            />
          ))}
        </div>
      </section>

      {/* Grouped Means & Trimester Evolution (1r Trim. -> 3r Trim.) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GroupedComparisonBarChart
          chartId={`${idPrefix}chart-pacbal-grouped`}
          title={selectedCourse === 'ALL' ? 'Comparativa d’indicadors entre cursos' : `Mitjanes d’indicadors PACBAL (${effectiveCourse})`}
          subtitle={groupedSubtitle}
          items={groupedItems}
          series={groupedSeries}
          maxY={groupedMaxY}
          unitLabel={selectedCourse === 'ALL' ? '%' : ''}
        />

        <MultiLineTrendChart
          chartId={`${idPrefix}chart-trimester-pacbal`}
          title={`Evolució 1r → 3r Trimestre (${effectiveCourse} · ${academicYear})`}
          subtitle="Percentatge d’alumnat en nivell normatiu (% N) d’inici a final de curs"
          points={trimesterTrendPoints}
          series={trimesterSeries}
          maxY={100}
          unitLabel="%"
        />
      </div>

      {/* School Overview across enabled courses */}
      <StackedDistributionChart
        chartId={`${idPrefix}chart-school-courses-summary`}
        title={`Comparativa global de cursos de l’escola (${TRIMESTER_LABELS[effectiveTrimester]})`}
        subtitle={enabledCourses
          .map((c) => `${c} (${getCourseLineCount(c)} ${getCourseLineCount(c) === 1 ? 'grup' : 'grups'})`)
          .join(' · ')}
        data={courseSummaryStacked}
      />
    </div>
  );
};
