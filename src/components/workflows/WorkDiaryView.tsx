import { Download, FileDown, Printer, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportCsv, exportWordDoc, printDocument } from '../../lib/exportUtils';
import type { Course, DiaryStatus, WorkDiaryEntry } from '../../types';

interface WorkDiaryViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

export function WorkDiaryView({ course, onCourseUpdated }: WorkDiaryViewProps) {
  const [entries, setEntries] = useState<WorkDiaryEntry[]>(course.workDiary);
  const [overallAssessment, setOverallAssessment] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEntries(course.workDiary);
  }, [course.workDiary]);

  const updateEntry = (id: string, patch: Partial<WorkDiaryEntry>) => {
    setEntries((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveWorkDiary(course.id, entries);
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save work diary.');
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeDeviations = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeWorkDiary(course.id, entries);
      await onCourseUpdated(res.course);
      setOverallAssessment(res.overallAssessment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze deviations.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExportCsv = () => {
    exportCsv(
      `${course.code}-official-work-diary.csv`,
      [
        'Week',
        'Schedule',
        'Unit',
        'Planned Topics',
        'Actual Covered',
        'Status',
        'Classes Planned',
        'Classes Conducted',
        'Deviation Log',
        'Makeup Plan',
      ],
      entries.map((e) => [
        `Week ${e.weekNumber}`,
        e.dateRange,
        e.unit,
        e.plannedTopics.join('; '),
        e.actualCovered,
        e.status,
        e.classesPlanned,
        e.classesConducted,
        e.deviationNotes,
        e.aiMakeupPlan,
      ])
    );
  };

  const handleExportWord = () => {
    const html = `
      <h1>Official Faculty Work Diary — ${course.code}: ${course.title}</h1>
      <div class="meta">${course.department} · ${course.semester}</div>
      <table>
        <thead>
          <tr><th>Week</th><th>Planned Syllabus</th><th>Actual Delivered</th><th>Status</th><th>Classes</th><th>Deviations & Makeup Plan</th></tr>
        </thead>
        <tbody>
          ${entries
            .map(
              (e) => `<tr>
                <td>W${e.weekNumber}<br/>${e.dateRange}</td>
                <td><strong>${e.unit}</strong><br/>${e.plannedTopics.join(', ')}</td>
                <td>${e.actualCovered || '-'}</td>
                <td>${e.status}</td>
                <td>${e.classesConducted}/${e.classesPlanned}</td>
                <td>${e.deviationNotes ? `<strong>Gap:</strong> ${e.deviationNotes}<br/>` : ''}${e.aiMakeupPlan ? `<strong>Makeup:</strong> ${e.aiMakeupPlan}` : ''}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
    exportWordDoc(`${course.code}-work-diary.doc`, `${course.code} Work Diary`, html);
  };

  const completedCount = entries.filter((e) => e.status === 'Completed').length;
  const deviationCount = entries.filter(
    (e) => e.status === 'Partial' || e.status === 'Not Done'
  ).length;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            4. Work Diary Preparation
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Auto-synced from Syllabus Division. Record weekly completion status and generate AI remedial plans for missed classes.
          </p>
        </div>

        {entries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAnalyzeDeviations}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{analyzing ? 'Analyzing Gaps...' : 'Analyze Deviations & Plan Makeup'}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Diary'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={printDocument}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="no-print p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {overallAssessment && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">AI Schedule Assessment: </span>
          {overallAssessment}
        </div>
      )}

      {entries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Work Diary rows are automatically generated once you save a Syllabus Division.
          </p>
        </div>
      ) : (
        <div className="print-sheet bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold text-sm text-slate-900">
              {course.code} Official Teaching Log
            </span>
            <span className="font-mono tabular-nums">
              Completed: {completedCount} · Deviations: {deviationCount} · Total:{' '}
              {entries.length} weeks
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium w-24">Week</th>
                  <th className="px-4 py-3 font-medium w-56">Planned Topics</th>
                  <th className="px-4 py-3 font-medium w-56">Actual Classes Covered</th>
                  <th className="px-4 py-3 font-medium w-36">Status</th>
                  <th className="px-4 py-3 font-medium w-24">Classes</th>
                  <th className="px-4 py-3 font-medium">Deviation & AI Makeup Plan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {entries.map((entry) => {
                  const statusTone =
                    entry.status === 'Completed'
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50/50'
                      : entry.status === 'Partial'
                        ? 'text-amber-800 border-amber-200 bg-amber-50/50'
                        : entry.status === 'Not Done'
                          ? 'text-red-700 border-red-200 bg-red-50/50'
                          : 'text-slate-700 border-slate-200 bg-white';
                  return (
                    <tr key={entry.id} className="align-top">
                      <td className="px-4 py-3 font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">
                          W{entry.weekNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">{entry.dateRange}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{entry.unit}</div>
                        <div className="text-slate-600 mt-0.5">
                          {entry.plannedTopics.join(', ')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <textarea
                          rows={2}
                          value={entry.actualCovered}
                          onChange={(e) =>
                            updateEntry(entry.id, { actualCovered: e.target.value })
                          }
                          placeholder="Record topics covered in class..."
                          className="w-full px-2 py-1.5 border border-slate-200 rounded text-slate-800"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={entry.status}
                          onChange={(e) =>
                            updateEntry(entry.id, {
                              status: e.target.value as DiaryStatus,
                            })
                          }
                          className={`w-full px-2 py-1.5 rounded border font-medium ${statusTone}`}
                        >
                          <option value="Upcoming">Upcoming</option>
                          <option value="Completed">Completed</option>
                          <option value="Partial">Partial</option>
                          <option value="Not Done">Not Done</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={10}
                            value={entry.classesConducted}
                            onChange={(e) =>
                              updateEntry(entry.id, {
                                classesConducted: Number(e.target.value),
                              })
                            }
                            className="w-11 px-1.5 py-1 border border-slate-200 rounded text-center"
                          />
                          <span className="text-slate-400">/</span>
                          <span className="text-slate-600">{entry.classesPlanned}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 space-y-1.5">
                        <input
                          type="text"
                          value={entry.deviationNotes}
                          onChange={(e) =>
                            updateEntry(entry.id, { deviationNotes: e.target.value })
                          }
                          placeholder="Deviation reason / gap..."
                          className="w-full px-2 py-1 border border-slate-200 rounded text-slate-700"
                        />
                        <textarea
                          rows={2}
                          value={entry.aiMakeupPlan}
                          onChange={(e) =>
                            updateEntry(entry.id, { aiMakeupPlan: e.target.value })
                          }
                          placeholder="Makeup plan..."
                          className="w-full px-2 py-1 border border-slate-200 rounded text-slate-600 bg-slate-50/70"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
