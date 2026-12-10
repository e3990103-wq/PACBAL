import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { BaremMap, CourseLevel, SchoolLinesConfig, TrimesterId } from '../types/pacbal';
import {
  COURSE_LABELS,
  COURSE_TRIMESTER_METRICS,
  DEFAULT_BAREMS,
  METRIC_DEFINITIONS,
  TRIMESTER_IDS,
  TRIMESTER_LABELS,
} from '../data/pacbalBarems';
import { formatThresholdRange } from '../utils/pacbalStats';
import { CourseSetupWizard } from './CourseSetupWizard';

interface BaremsSettingsProps {
  schoolConfig: SchoolLinesConfig;
  academicYear: string;
  availableYears: string[];
  barems: BaremMap;
  isSignedIn: boolean;
  isSaving: boolean;
  onGenerateWorkspace: (config: SchoolLinesConfig, academicYear: string, loadSampleData: boolean) => Promise<void>;
  onSaveSettingsToCloud: (config: SchoolLinesConfig) => Promise<void>;
  onOpenShare?: () => void;
}

export const BaremsSettings: React.FC<BaremsSettingsProps> = ({
  schoolConfig,
  academicYear,
  availableYears,
  barems,
  isSignedIn,
  isSaving,
  onGenerateWorkspace,
  onSaveSettingsToCloud,
  onOpenShare,
}) => {
  const [editCourse, setEditCourse] = useState<CourseLevel>('I5');
  const [editTrimester, setEditTrimester] = useState<TrimesterId>('T1');

  const metricKeys = COURSE_TRIMESTER_METRICS[editCourse][editTrimester];
  const currentThresholds = (barems[editCourse] ?? DEFAULT_BAREMS[editCourse])[editTrimester];

  return (
    <div className="space-y-6">
      {/* Same UI as "Configurar cursos i grups" */}
      <CourseSetupWizard
        embedded
        initialConfig={schoolConfig}
        initialYear={academicYear}
        availableYears={availableYears}
        isSignedIn={isSignedIn}
        isSaving={isSaving}
        onGenerate={onGenerateWorkspace}
        onSaveToCloud={onSaveSettingsToCloud}
        onOpenShare={onOpenShare}
      />

      {/* Read-Only Barem Thresholds (T1 & T3 only) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Barems de puntuació per curs i trimestre</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Consulta els punts de tall oficials de Normatiu (N), Petit Risc (PR) i Risc Alt (R) per al 1r i 3r trimestre.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-lg">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            Només consulta (no modificable)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 mb-5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['I5', '1r', '2n'] as CourseLevel[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setEditCourse(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  editCourse === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {COURSE_LABELS[c]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {TRIMESTER_IDS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setEditTrimester(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  editTrimester === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {TRIMESTER_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-3 font-semibold">Indicador</th>
                <th className="py-2.5 px-3 font-semibold">Descripció</th>
                <th className="py-2.5 px-3 font-semibold">Mínim Petit Risc (PR)</th>
                <th className="py-2.5 px-3 font-semibold">Mínim Normatiu (N)</th>
                <th className="py-2.5 px-3 font-semibold">Màxim escala</th>
                <th className="py-2.5 px-3 font-semibold">Intervals</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metricKeys.map((key) => {
                const def = METRIC_DEFINITIONS[key];
                const t = currentThresholds[key] ?? { prMin: 4, normMin: 7, maxScore: 10 };
                const ranges = formatThresholdRange(t);
                return (
                  <tr key={key} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{def.shortLabel}</div>
                      <div className="text-[11px] text-slate-500">{def.fullLabel}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[260px]">{def.description}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-900 font-medium">
                      {t.prMin}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-900 font-medium">
                      {t.normMin}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-900 font-medium">
                      {t.maxScore}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[11px]">
                      <span className="text-rose-700 mr-3">R: {ranges.r}</span>
                      <span className="text-amber-700 mr-3">PR: {ranges.pr}</span>
                      <span className="text-emerald-700">N: {ranges.n}</span>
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
