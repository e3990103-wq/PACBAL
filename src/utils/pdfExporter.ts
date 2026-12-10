import { jsPDF } from 'jspdf';
import { AssessmentSheet, BaremMap, CourseLevel, SheetSummary, TrimesterId } from '../types/pacbal';
import { COURSE_LABELS, TRIMESTER_LABELS, TIER_LABELS } from '../data/pacbalBarems';
import { classifyStudentOverall } from './pacbalStats';

async function svgElementToPngDataUrl(svgEl: SVGSVGElement): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const viewBox = svgEl.viewBox.baseVal;
    const vbWidth = viewBox && viewBox.width > 0 ? viewBox.width : 760;
    const vbHeight = viewBox && viewBox.height > 0 ? viewBox.height : 300;

    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('width', String(vbWidth * 2));
    cloned.setAttribute('height', String(vbHeight * 2));

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(cloned);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = vbWidth * 2;
        canvas.height = vbHeight * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png', 0.95);
        URL.revokeObjectURL(url);
        resolve({ dataUrl, width: vbWidth, height: vbHeight });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  } catch {
    return null;
  }
}

export interface PdfExportOptions {
  schoolName: string;
  academicYear: string;
  courseLabel: string;
  lineLabel: string;
  trimesterLabel: string;
  summary: SheetSummary;
  chartIds: string[];
  activeSheet?: AssessmentSheet;
  activeCourse?: CourseLevel;
  activeTrimester?: TrimesterId;
  barems?: BaremMap;
  includeRoster?: boolean;
}

export async function exportPacbalReportToPdf(options: PdfExportOptions): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 16;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentW, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`PACBAL · Informe de Resultats`, margin + 5, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${options.schoolName}  |  Curs ${options.academicYear}  |  ${options.courseLabel} (${options.lineLabel})  |  ${options.trimesterLabel}`,
    margin + 5,
    y + 15
  );
  y += 26;

  // Global Recommendations Summary Box
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Resum Global de Recomanacions', margin, y);
  y += 5;

  const { overallCounts, overallPercentages, totalStudentsWithData } = options.summary;
  const boxW = (contentW - 8) / 3;
  const summaryCards: Array<{ title: string; count: number; pct: number; rgb: [number, number, number] }> = [
    { title: 'Normatiu nivell curs (N)', count: overallCounts.N, pct: overallPercentages.N, rgb: [22, 163, 74] },
    { title: 'Intervenció addicional (PR)', count: overallCounts.PR, pct: overallPercentages.PR, rgb: [217, 119, 6] },
    { title: 'Intervenció substancial (R)', count: overallCounts.R, pct: overallPercentages.R, rgb: [220, 38, 38] },
  ];

  summaryCards.forEach((card, idx) => {
    const bx = margin + idx * (boxW + 4);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(bx, y, boxW, 18, 2, 2, 'FD');

    doc.setFillColor(card.rgb[0], card.rgb[1], card.rgb[2]);
    doc.rect(bx + 3, y + 4, 2.5, 10, 'F');

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(card.title, bx + 8, y + 6.5);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`${card.pct.toFixed(1)}% (${card.count}/${totalStudentsWithData})`, bx + 8, y + 14);
  });
  y += 24;

  // Statistical Table per Indicator PACBAL
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Estadístiques per Indicador PACBAL', margin, y);
  y += 4;

  const colWidths = [56, 20, 20, 20, 20, 22, 24];
  const headers = ['Indicador', 'Avaluats', 'Promig', 'Desv.E.', '% N', '% PR', '% R'];

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentW, 7, 'F');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  let cx = margin + 2;
  headers.forEach((h, idx) => {
    doc.text(h, cx, y + 4.8);
    cx += colWidths[idx];
  });
  y += 7;

  doc.setFont('helvetica', 'normal');
  options.summary.metrics.forEach((m, rIdx) => {
    if (y > pageH - 20) {
      doc.addPage();
      y = 16;
    }
    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, 6.5, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6.5, margin + contentW, y + 6.5);

    const rowVals = [
      `${m.shortLabel} · ${m.fullLabel}`.slice(0, 32),
      String(m.countEvaluated),
      m.mean !== null ? m.mean.toFixed(2) : '—',
      m.stdDev !== null ? m.stdDev.toFixed(2) : '—',
      `${m.percentages.N.toFixed(1)}%`,
      `${m.percentages.PR.toFixed(1)}%`,
      `${m.percentages.R.toFixed(1)}%`,
    ];

    doc.setTextColor(15, 23, 42);
    let rx = margin + 2;
    rowVals.forEach((val, idx) => {
      doc.text(val, rx, y + 4.5);
      rx += colWidths[idx];
    });
    y += 6.5;
  });

  y += 8;

  // Render all visible SVG charts onto PDF (indicator charts 2-per-row, wide charts full width)
  const indicatorIds = options.chartIds.filter((id) => id.includes('chart-indicator-'));
  const wideIds = options.chartIds.filter((id) => !id.includes('chart-indicator-'));

  if (indicatorIds.length > 0) {
    const colW = (contentW - 6) / 2;
    for (let i = 0; i < indicatorIds.length; i += 2) {
      const leftEl = document.getElementById(indicatorIds[i]) as SVGSVGElement | null;
      const rightEl = i + 1 < indicatorIds.length ? (document.getElementById(indicatorIds[i + 1]) as SVGSVGElement | null) : null;
      const leftRendered = leftEl ? await svgElementToPngDataUrl(leftEl) : null;
      const rightRendered = rightEl ? await svgElementToPngDataUrl(rightEl) : null;

      if (!leftRendered && !rightRendered) continue;
      const sample = leftRendered || rightRendered!;
      const imgH = (sample.height / sample.width) * colW;

      if (y + imgH > pageH - 14) {
        doc.addPage();
        y = 16;
      }
      if (leftRendered) {
        doc.addImage(leftRendered.dataUrl, 'PNG', margin, y, colW, imgH);
      }
      if (rightRendered) {
        doc.addImage(rightRendered.dataUrl, 'PNG', margin + colW + 6, y, colW, imgH);
      }
      y += imgH + 6;
    }
  }

  for (const chartId of wideIds) {
    const svgEl = document.getElementById(chartId) as SVGSVGElement | null;
    if (!svgEl) continue;
    const rendered = await svgElementToPngDataUrl(svgEl);
    if (!rendered) continue;

    const imgW = contentW;
    const imgH = (rendered.height / rendered.width) * imgW;

    if (y + imgH > pageH - 14) {
      doc.addPage();
      y = 16;
    }
    doc.addImage(rendered.dataUrl, 'PNG', margin, y, imgW, imgH);
    y += imgH + 6;
  }

  // Optional Student Roster Table
  if (options.includeRoster && options.activeSheet && options.activeCourse && options.activeTrimester) {
    const populatedStudents = options.activeSheet.students.filter(
      (s) => s.name.trim() !== '' || Object.values(s.scores).some((v) => v !== null && v !== undefined)
    );
    if (populatedStudents.length > 0) {
      doc.addPage();
      y = 16;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Acta d’alumnat · ${COURSE_LABELS[options.activeCourse]} · Línia ${options.activeSheet.line} · ${TRIMESTER_LABELS[options.activeTrimester]}`,
        margin,
        y
      );
      y += 6;

      const metricCols = options.summary.metrics.slice(0, 8);
      const nameW = 42;
      const recW = 36;
      const numW = 10;
      const scoreW = (contentW - numW - nameW - recW) / Math.max(1, metricCols.length);

      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentW, 7, 'F');
      doc.setFontSize(7.5);
      doc.text('#', margin + 2, y + 4.8);
      doc.text('Alumne/a', margin + numW + 2, y + 4.8);
      metricCols.forEach((m, idx) => {
        doc.text(m.shortLabel, margin + numW + nameW + idx * scoreW + 1, y + 4.8);
      });
      doc.text('Recomanació', margin + contentW - recW + 2, y + 4.8);
      y += 7;

      doc.setFont('helvetica', 'normal');
      populatedStudents.forEach((stu) => {
        if (y > pageH - 16) {
          doc.addPage();
          y = 16;
        }
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, y + 6, margin + contentW, y + 6);
        doc.setTextColor(15, 23, 42);
        doc.text(String(stu.number), margin + 2, y + 4.2);
        doc.text((stu.name || `Alumne ${stu.number}`).slice(0, 22), margin + numW + 2, y + 4.2);
        metricCols.forEach((m, idx) => {
          const val = stu.scores[m.key];
          doc.text(val !== null && val !== undefined ? String(val) : '—', margin + numW + nameW + idx * scoreW + 2, y + 4.2);
        });
        const tier = classifyStudentOverall(stu, options.activeCourse!, options.activeTrimester!, options.barems);
        const tierText = tier ? TIER_LABELS[tier].recommendation : 'Sense dades';
        doc.text(tierText.slice(0, 22), margin + contentW - recW + 2, y + 4.2);
        y += 6;
      });
    }
  }

  const fileSafeCourse = options.courseLabel.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`PACBAL_${options.academicYear}_${fileSafeCourse}.pdf`);
}
