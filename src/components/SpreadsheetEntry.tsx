import React, { useMemo, useRef } from 'react';
import { Download, Plus, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import {
  AssessmentSheet,
  BaremMap,
  RiskTier,
  StudentEntry,
} from '../types/pacbal';
import {
  COURSE_LABELS,
  COURSE_TRIMESTER_METRICS,
  METRIC_DEFINITIONS,
  TIER_LABELS,
  TRIMESTER_LABELS,
} from '../data/pacbalBarems';
import {
  classifyScore,
  classifyStudentOverall,
  computeSheetSummary,
  createEmptyStudents,
  formatThresholdRange,
} from '../utils/pacbalStats';

interface SpreadsheetEntryProps {
  sheet: AssessmentSheet;
  barems: BaremMap;
  isSaving: boolean;
  isSignedIn: boolean;
  onUpdateSheet: (updated: AssessmentSheet) => void;
  onSaveToCloud: (sheet: AssessmentSheet) => Promise<void>;
}

const TIER_CELL_STYLE: Record<RiskTier, string> = {
  N: 'bg-emerald-50/70 text-emerald-900 border-emerald-200 focus:bg-white',
  PR: 'bg-amber-50/70 text-amber-900 border-amber-200 focus:bg-white',
  R: 'bg-rose-50/80 text-rose-900 border-rose-200 focus:bg-white',
};

const TIER_BADGE_TEXT: Record<RiskTier, string> = {
  N: 'text-emerald-700',
  PR: 'text-amber-700',
  R: 'text-rose-700',
};

export const SpreadsheetEntry: React.FC<SpreadsheetEntryProps> = ({
  sheet,
  barems,
  isSaving,
  isSignedIn,
  onUpdateSheet,
  onSaveToCloud,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const metricKeys = COURSE_TRIMESTER_METRICS[sheet.course][sheet.trimester];
  const courseBarems = barems[sheet.course][sheet.trimester];

  const summary = useMemo(
    () => computeSheetSummary(sheet.students, sheet.course, sheet.trimester, barems),
    [sheet.students, sheet.course, sheet.trimester, barems]
  );

  const handleStudentChange = (idx: number, field: 'name' | 'notes', value: string) => {
    const nextStudents = sheet.students.map((s, i) => (i === idx ? { ...s, [field]: value } : s));
    onUpdateSheet({ ...sheet, students: nextStudents });
  };

  const handleScoreChange = (idx: number, metricKey: string, rawVal: string) => {
    const trimmed = rawVal.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) return;

    const nextStudents = sheet.students.map((s, i) => {
      if (i !== idx) return s;
      return {
        ...s,
        scores: {
          ...s.scores,
          [metricKey]: parsed,
        },
      };
    });
    onUpdateSheet({ ...sheet, students: nextStudents });
  };

  const handleAddRow = () => {
    if (sheet.students.length >= 40) return;
    const nextNum = sheet.students.length + 1;
    const nextStudents: StudentEntry[] = [
      ...sheet.students,
      { id: `stu_${Date.now()}_${nextNum}`, number: nextNum, name: '', scores: {} },
    ];
    onUpdateSheet({ ...sheet, students: nextStudents });
  };

  const handleRemoveRow = (idx: number) => {
    if (sheet.students.length <= 1) return;
    const nextStudents = sheet.students
      .filter((_, i) => i !== idx)
      .map((s, i) => ({ ...s, number: i + 1 }));
    onUpdateSheet({ ...sheet, students: nextStudents });
  };

  const handleClearSheet = () => {
    onUpdateSheet({
      ...sheet,
      students: createEmptyStudents(25),
    });
  };

  const handleExportCsv = () => {
    const headers = ['Num', 'Alumne', ...metricKeys.map((k) => METRIC_DEFINITIONS[k].shortLabel), 'Recomanacio'];
    const rows = sheet.students.map((s) => {
      const tier = classifyStudentOverall(s, sheet.course, sheet.trimester, barems);
      return [
        s.number,
        `"${(s.name || '').replace(/"/g, '""')}"`,
        ...metricKeys.map((k) => (s.scores[k] !== null && s.scores[k] !== undefined ? s.scores[k] : '')),
        tier ? TIER_LABELS[tier].recommendation : '',
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PACBAL_${sheet.academicYear}_${sheet.course}_Linia${sheet.line}_${sheet.trimester}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) return;

      const parsedStudents: StudentEntry[] = [];
      let rowNum = 1;
      for (let i = 1; i < lines.length && parsedStudents.length < 40; i++) {
        const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const firstAsNum = Number(cols[0]);
        const name = Number.isNaN(firstAsNum) ? cols[0] : cols[1] || '';
        const scoreStartIdx = Number.isNaN(firstAsNum) ? 1 : 2;

        const hasAny = cols.slice(scoreStartIdx).some((v) => v !== '' && !Number.isNaN(Number(v)));
        if (!name && !hasAny) continue;

        const scores: Record<string, number | null> = {};
        metricKeys.forEach((k, mIdx) => {
          const raw = cols[scoreStartIdx + mIdx];
          if (raw !== undefined && raw !== '' && !Number.isNaN(Number(raw))) {
            scores[k] = Number(raw);
          }
        });

        parsedStudents.push({
          id: `stu_imp_${rowNum}`,
          number: rowNum++,
          name: name || `Alumne ${rowNum - 1}`,
          scores,
        });
      }

      if (parsedStudents.length > 0) {
        onUpdateSheet({ ...sheet, students: parsedStudents });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Sheet Metadata Header (Spreadsheet Top Band) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{sheet.schoolName}</span>
              <span aria-hidden="true">·</span>
              <span>Curs {sheet.academicYear}</span>
              <span aria-hidden="true">·</span>
              <span>{COURSE_LABELS[sheet.course]}</span>
              <span aria-hidden="true">·</span>
              <span>Línia {sheet.line}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              Full de recollida · {TRIMESTER_LABELS[sheet.trimester]}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
              <span>Data</span>
              <input
                type="date"
                value={sheet.assessmentDate}
                onChange={(e) => onUpdateSheet({ ...sheet, assessmentDate: e.target.value })}
                className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
              />
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleImportCsv}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar CSV
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={handleClearSheet}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Buidar
            </button>
            {isSignedIn && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => onSaveToCloud(sheet)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Desant...' : 'Desar full'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main PACBAL Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              {/* Super-header matching PACBAL spreadsheet */}
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th colSpan={2} className="px-3 py-2 font-semibold border-r border-slate-200">
                  Alumnat del grup ({sheet.students.length} files)
                </th>
                <th
                  colSpan={metricKeys.length}
                  className="px-3 py-2 font-semibold text-center border-r border-slate-200 bg-slate-100/70"
                >
                  Indicadors PACBAL · {sheet.course} ({sheet.trimester})
                </th>
                <th className="px-3 py-2 font-semibold text-center">Recomanacions</th>
              </tr>

              {/* Metric Header + Barem Thresholds (exact spreadsheet style) */}
              <tr className="border-b border-slate-200 bg-white align-top">
                <th className="w-10 px-2 py-2.5 text-center font-semibold text-slate-500 border-r border-slate-200">
                  #
                </th>
                <th className="min-w-[165px] px-3 py-2.5 font-semibold text-slate-700 border-r border-slate-200">
                  Alumne/a
                </th>
                {metricKeys.map((key) => {
                  const def = METRIC_DEFINITIONS[key];
                  const t = courseBarems[key];
                  const ranges = t ? formatThresholdRange(t) : { r: '-', pr: '-', n: '-' };
                  return (
                    <th
                      key={key}
                      className="min-w-[96px] px-2 py-2 text-center border-r border-slate-200"
                      title={def.fullLabel}
                    >
                      <div className="font-bold text-slate-900 text-xs">{def.shortLabel}</div>
                      <div className="text-[10px] font-normal text-slate-500 truncate max-w-[110px] mx-auto">
                        {def.fullLabel}
                      </div>
                      <div className="mt-1.5 space-y-0.5 text-[10px] font-mono tabular-nums leading-tight">
                        <div className="text-rose-700">R: {ranges.r}</div>
                        <div className="text-amber-700">PR: {ranges.pr}</div>
                        <div className="text-emerald-700">N: {ranges.n}</div>
                      </div>
                    </th>
                  );
                })}
                <th className="min-w-[155px] px-3 py-2.5 text-center font-semibold text-slate-700">
                  Nivell de suport
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {sheet.students.map((stu, rIdx) => {
                const overall = classifyStudentOverall(stu, sheet.course, sheet.trimester, barems);
                return (
                  <tr key={stu.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-2 py-1.5 text-center font-mono tabular-nums text-slate-400 border-r border-slate-100">
                      {stu.number}
                    </td>
                    <td className="px-2 py-1 border-r border-slate-100">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={stu.name}
                          placeholder={`Alumne ${stu.number}`}
                          onChange={(e) => handleStudentChange(rIdx, 'name', e.target.value)}
                          className="w-full px-2 py-1 text-xs text-slate-900 bg-transparent border border-transparent rounded hover:border-slate-200 focus:border-sky-500 focus:bg-white focus:outline-none"
                        />
                        {sheet.students.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(rIdx)}
                            title="Eliminar fila"
                            className="p-1 text-slate-300 hover:text-rose-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>

                    {metricKeys.map((key) => {
                      const val = stu.scores[key];
                      const threshold = courseBarems[key];
                      const tier = threshold ? classifyScore(val, threshold) : null;
                      const style = tier
                        ? TIER_CELL_STYLE[tier]
                        : 'bg-white text-slate-900 border-slate-200';
                      return (
                        <td key={key} className="px-1.5 py-1 border-r border-slate-100 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={999}
                              step="1"
                              value={val === null || val === undefined ? '' : val}
                              onChange={(e) => handleScoreChange(rIdx, key, e.target.value)}
                              className={`w-14 px-1.5 py-1 text-center font-mono tabular-nums text-xs border rounded focus:outline-none focus:ring-1 focus:ring-sky-500 ${style}`}
                            />
                            {tier && (
                              <span className={`text-[10px] font-bold w-4 text-left ${TIER_BADGE_TEXT[tier]}`}>
                                {tier}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    <td className="px-3 py-1.5 text-center font-medium">
                      {overall ? (
                        <span className={`text-xs font-semibold ${TIER_BADGE_TEXT[overall]}`}>
                          {TIER_LABELS[overall].recommendation}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Spreadsheet Footer Summary Rows (Promig, Desv. Estd., N/PR/R Counts & Percentages) */}
            <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-mono tabular-nums text-xs">
              <tr>
                <td colSpan={2} className="px-3 py-2 font-sans font-semibold text-slate-800 border-r border-slate-200">
                  Promig (Mitjana)
                </td>
                {summary.metrics.map((m) => (
                  <td key={m.key} className="px-2 py-2 text-center font-semibold text-slate-900 border-r border-slate-200">
                    {m.mean !== null ? m.mean.toFixed(2) : '—'}
                  </td>
                ))}
                <td className="px-3 py-2 text-center text-slate-500 font-sans">
                  {summary.totalStudentsWithData} avaluats
                </td>
              </tr>
              <tr className="border-t border-slate-200">
                <td colSpan={2} className="px-3 py-2 font-sans font-semibold text-slate-700 border-r border-slate-200">
                  Desv. Estd.
                </td>
                {summary.metrics.map((m) => (
                  <td key={m.key} className="px-2 py-2 text-center text-slate-700 border-r border-slate-200">
                    {m.stdDev !== null ? m.stdDev.toFixed(2) : '—'}
                  </td>
                ))}
                <td className="px-3 py-2" />
              </tr>

              {/* Counts per tier */}
              {(['N', 'PR', 'R'] as RiskTier[]).map((tier) => (
                <tr key={`count_${tier}`} className="border-t border-slate-200 bg-white">
                  <td colSpan={2} className="px-3 py-1.5 font-sans text-slate-700 border-r border-slate-200">
                    <span className={`font-semibold ${TIER_BADGE_TEXT[tier]}`}>{tier}</span> · Recompte (
                    {TIER_LABELS[tier].full})
                  </td>
                  {summary.metrics.map((m) => (
                    <td key={m.key} className="px-2 py-1.5 text-center text-slate-800 border-r border-slate-200">
                      {m.counts[tier]}
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-center font-semibold text-slate-900">
                    {summary.overallCounts[tier]}
                  </td>
                </tr>
              ))}

              {/* Percentages per tier */}
              {(['N', 'PR', 'R'] as RiskTier[]).map((tier) => (
                <tr key={`pct_${tier}`} className="border-t border-slate-200 bg-slate-50/60">
                  <td colSpan={2} className="px-3 py-1.5 font-sans text-slate-700 border-r border-slate-200">
                    <span className={`font-semibold ${TIER_BADGE_TEXT[tier]}`}>% {tier}</span> · Percentatge
                  </td>
                  {summary.metrics.map((m) => (
                    <td key={m.key} className="px-2 py-1.5 text-center text-slate-800 border-r border-slate-200">
                      {m.countEvaluated > 0 ? `${m.percentages[tier].toFixed(1)}%` : '—'}
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-center font-bold text-slate-900">
                    {summary.totalStudentsWithData > 0 ? `${summary.overallPercentages[tier].toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tfoot>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleAddRow}
            disabled={sheet.students.length >= 40}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Afegir alumne (màx. 40)
          </button>

          <div className="flex flex-wrap items-center gap-6 text-xs tabular-nums">
            <span className="text-emerald-700 font-semibold">
              Normatiu nivell curs: {summary.overallCounts.N} ({summary.overallPercentages.N.toFixed(1)}%)
            </span>
            <span className="text-amber-700 font-semibold">
              Intervenció addicional: {summary.overallCounts.PR} ({summary.overallPercentages.PR.toFixed(1)}%)
            </span>
            <span className="text-rose-700 font-semibold">
              Intervenció substancial: {summary.overallCounts.R} ({summary.overallPercentages.R.toFixed(1)}%)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
