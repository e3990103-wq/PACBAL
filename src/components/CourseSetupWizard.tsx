import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Save, Share2 } from 'lucide-react';
import { CourseLevel, GroupCount, SchoolLinesConfig } from '../types/pacbal';
import { ACADEMIC_YEARS, COURSE_LABELS, getLinesForCount } from '../data/pacbalBarems';

interface CourseSetupWizardProps {
  initialConfig: SchoolLinesConfig;
  initialYear: string;
  availableYears?: string[];
  isSignedIn?: boolean;
  isSaving?: boolean;
  embedded?: boolean;
  isNewCenterFlow?: boolean;
  onGenerate: (config: SchoolLinesConfig, academicYear: string, loadSampleData: boolean) => void;
  onSaveToCloud?: (config: SchoolLinesConfig) => Promise<void>;
  onOpenShare?: () => void;
}

const GROUP_OPTIONS: Array<{ value: GroupCount; label: string }> = [
  { value: 0, label: 'Cap' },
  { value: 1, label: '1 grup' },
  { value: 2, label: '2 grups' },
  { value: 3, label: '3 grups' },
];

export const CourseSetupWizard: React.FC<CourseSetupWizardProps> = ({
  initialConfig,
  initialYear,
  availableYears = ACADEMIC_YEARS,
  isSignedIn = false,
  isSaving = false,
  embedded = false,
  isNewCenterFlow = false,
  onGenerate,
  onSaveToCloud,
  onOpenShare,
}) => {
  const [schoolName, setSchoolName] = useState(initialConfig.schoolName);
  const [academicYear, setAcademicYear] = useState(initialYear);
  const [p5Lines, setP5Lines] = useState<GroupCount>(initialConfig.p5Lines);
  const [r1Lines, setR1Lines] = useState<GroupCount>(initialConfig.r1Lines);
  const [r2Lines, setR2Lines] = useState<GroupCount>(initialConfig.r2Lines);
  const [useSampleData, setUseSampleData] = useState<boolean>(!isNewCenterFlow);

  useEffect(() => {
    setSchoolName(initialConfig.schoolName);
    setP5Lines(initialConfig.p5Lines);
    setR1Lines(initialConfig.r1Lines);
    setR2Lines(initialConfig.r2Lines);
  }, [initialConfig]);

  useEffect(() => {
    setAcademicYear(initialYear);
  }, [initialYear]);

  useEffect(() => {
    if (isNewCenterFlow) {
      setUseSampleData(false);
    }
  }, [isNewCenterFlow]);

  const totalGroups = p5Lines + r1Lines + r2Lines;
  const totalSheets = totalGroups * 2; // 1r i 3r Trimestre

  const applyAllPreset = (count: 1 | 2 | 3) => {
    setP5Lines(count);
    setR1Lines(count);
    setR2Lines(count);
  };

  const buildCurrentConfig = (): SchoolLinesConfig => {
    const mode =
      p5Lines === 1 && r1Lines === 1 && r2Lines === 1
        ? '1'
        : p5Lines === 2 && r1Lines === 2 && r2Lines === 2
        ? '2'
        : p5Lines === 3 && r1Lines === 3 && r2Lines === 3
        ? '3'
        : 'custom';

    return {
      schoolName: schoolName.trim() || 'Nou centre',
      defaultLinesMode: mode,
      p5Lines,
      r1Lines,
      r2Lines,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (totalGroups === 0) return;
    onGenerate(buildCurrentConfig(), academicYear, useSampleData);
  };

  const yearOptions = Array.from(new Set([...ACADEMIC_YEARS, ...availableYears])).sort();

  const courseRows: Array<{
    course: CourseLevel;
    count: GroupCount;
    setCount: (val: GroupCount) => void;
  }> = [
    { course: 'I5', count: p5Lines, setCount: setP5Lines },
    { course: '1r', count: r1Lines, setCount: setR1Lines },
    { course: '2n', count: r2Lines, setCount: setR2Lines },
  ];

  return (
    <div className={embedded ? 'w-full' : 'max-w-4xl mx-auto my-4'}>
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="max-w-xl">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-display">
              {isNewCenterFlow
                ? 'Crea la còpia independent del teu centre'
                : 'Configuració de cursos i grups del centre'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Selecciona quants grups té el teu centre a I5, 1r i 2n. A partir d’aquesta selecció generarem una còpia
              independent amb els fulls de recollida del 1r i 3r trimestre i totes les gràfiques.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Compartir enllaç inicial
              </button>
            )}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([1, 2, 3] as const).map((preset) => {
                const isMatch = p5Lines === preset && r1Lines === preset && r2Lines === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyAllPreset(preset)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      isMatch ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset} {preset === 1 ? 'Línia' : 'Línies'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* School & Academic Year */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Nom del centre educatiu</span>
            <input
              type="text"
              maxLength={120}
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Ex. Escola Sant Jordi"
              className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Curs acadèmic principal</span>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-sky-600"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Per-course group selectors */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-700">Nombre de grups per curs</div>
          <div className="grid grid-cols-1 gap-3">
            {courseRows.map(({ course, count, setCount }) => (
              <div
                key={course}
                className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50/50"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{COURSE_LABELS[course]}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {count === 0
                      ? 'Aquest curs no s’inclourà a l’aplicatiu'
                      : `Es generaran els grups ${getLinesForCount(count).map((l) => `${course} ${l}`).join(', ')} (1r i 3r Trimestre)`}
                  </div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  {GROUP_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCount(opt.value)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        count === opt.value
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Generated Preview & Initial Data Choice */}
        <div className="border-t border-slate-100 pt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Estructura generada: <strong>{totalGroups} grups</strong> · <strong>{totalSheets} fulls</strong> (1r i
                3r trimestre)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="initMode"
                  checked={!useSampleData}
                  onChange={() => setUseSampleData(false)}
                  className="text-sky-700 focus:ring-sky-600"
                />
                Començar amb fulls buits per introduir dades reals
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="initMode"
                  checked={useSampleData}
                  onChange={() => setUseSampleData(true)}
                  className="text-sky-700 focus:ring-sky-600"
                />
                Carregar dades de mostra per veure les gràfiques
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSignedIn && onSaveToCloud && (
              <button
                type="button"
                disabled={isSaving || totalGroups === 0}
                onClick={() => onSaveToCloud(buildCurrentConfig())}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Desant...' : 'Desar al núvol'}
              </button>
            )}
            <button
              type="submit"
              disabled={totalGroups === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              Generar aplicatiu
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
