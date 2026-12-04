import { Download, Plus, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { api } from '../../lib/api';
import { exportCsv } from '../../lib/exportUtils';
import type { Course, SyllabusWeek } from '../../types';

interface SyllabusDivisionViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

export function SyllabusDivisionView({
  course,
  onCourseUpdated,
}: SyllabusDivisionViewProps) {
  const [totalWeeks, setTotalWeeks] = useState(course.totalWeeks || 14);
  const [daysPerWeek, setDaysPerWeek] = useState(course.daysPerWeek || 3);
  const [holidays, setHolidays] = useState(course.holidays || '');
  const [rows, setRows] = useState<SyllabusWeek[]>(course.syllabusDivision);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setRows(course.syllabusDivision);
    setTotalWeeks(course.totalWeeks || 14);
    setDaysPerWeek(course.daysPerWeek || 3);
    setHolidays(course.holidays || '');
  }, [course]);

  const handleQuickPdfUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    setError(null);
    setNotice(null);
    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || '');
            resolve(str.includes(',') ? str.split(',')[1] : str);
          };
          reader.onerror = () => reject(new Error('Failed to read PDF file.'));
          reader.readAsDataURL(file);
        });
        const res = await api.ingestDocument(course.id, {
          title: file.name.replace(/\.pdf$/i, ''),
          sourceType: 'pdf',
          pdfBase64: base64,
        });
        await onCourseUpdated(res.course);
        setNotice(`Uploaded and indexed "${file.name}" (${res.chunkCount} RAG chunks).`);
      } else {
        const text = await file.text();
        const res = await api.ingestDocument(course.id, {
          title: file.name,
          sourceType: 'text',
          text,
        });
        await onCourseUpdated(res.course);
        setNotice(`Uploaded and indexed "${file.name}" (${res.chunkCount} RAG chunks).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.generateSyllabus(course.id, {
        totalWeeks,
        daysPerWeek,
        holidays,
      });
      await onCourseUpdated(res.course);
      setNotice('Generated balanced weekly syllabus division and synced Work Diary.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate division.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.saveSyllabus(course.id, {
        syllabusDivision: rows,
        totalWeeks,
        daysPerWeek,
        holidays,
      });
      await onCourseUpdated(res.course);
      setNotice('Saved syllabus division and synchronized Work Diary.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const updateRow = (id: string, patch: Partial<SyllabusWeek>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    const nextNum = rows.length + 1;
    setRows((prev) => [
      ...prev,
      {
        id: `week-${Date.now()}`,
        weekNumber: nextNum,
        dateRange: `Week ${nextNum}`,
        unit: 'New Unit',
        topics: ['Topic'],
        subtopics: [],
        readingHours: 3,
        complexity: 'Moderate',
        notes: '',
      },
    ]);
  };

  const deleteRow = (id: string) => {
    setRows((prev) =>
      prev
        .filter((r) => r.id !== id)
        .map((r, i) => ({ ...r, weekNumber: i + 1 }))
    );
  };

  const handleExportCsv = () => {
    exportCsv(
      `${course.code}-syllabus-division.csv`,
      [
        'Week',
        'Schedule Window',
        'Unit',
        'Topics',
        'Subtopics',
        'Est. Hours',
        'Complexity',
        'Notes',
      ],
      rows.map((r) => [
        r.weekNumber,
        r.dateRange,
        r.unit,
        r.topics.join('; '),
        r.subtopics.join('; '),
        r.readingHours,
        r.complexity,
        r.notes,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">1. Syllabus Division</h1>
          <p className="text-sm text-slate-600 mt-1">
            Divide indexed syllabus topics evenly across teaching weeks, accounting for complexity and holidays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploadingPdf ? 'Indexing PDF...' : 'Upload Syllabus PDF'}</span>
            <input
              type="file"
              accept=".pdf,.txt,.md"
              onChange={handleQuickPdfUpload}
              className="hidden"
            />
          </label>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV / Excel</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {/* Pacing Parameters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Total Weeks
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={totalWeeks}
              onChange={(e) => setTotalWeeks(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Days / Week
            </label>
            <input
              type="number"
              min={1}
              max={6}
              value={daysPerWeek}
              onChange={(e) => setDaysPerWeek(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Holidays / Excluded Dates
            </label>
            <input
              type="text"
              value={holidays}
              onChange={(e) => setHolidays(e.target.value)}
              placeholder="e.g., Week 7 Mid-term Break, Mar 17 Public Holiday"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <div className="sm:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || course.documents.length === 0}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'Dividing...' : 'Auto-Divide'}</span>
            </button>
          </div>
        </div>
        {course.documents.length === 0 && (
          <p className="text-xs text-amber-700 mt-3">
            Upload a syllabus PDF above or index text in the RAG Library to enable AI syllabus division.
          </p>
        )}
      </div>

      {/* Editable Division Table */}
      {rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            No weekly division generated yet. Upload your syllabus and click Auto-Divide.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="text-sm font-semibold text-slate-900">
              Weekly Teaching Schedule ({rows.length} weeks)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Week</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save & Sync Work Diary'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium w-16">Week</th>
                  <th className="px-4 py-3 font-medium w-36">Unit</th>
                  <th className="px-4 py-3 font-medium">Topics (comma separated)</th>
                  <th className="px-4 py-3 font-medium w-24">Hours</th>
                  <th className="px-4 py-3 font-medium w-32">Complexity</th>
                  <th className="px-4 py-3 font-medium w-48">Holiday / Pacing Note</th>
                  <th className="px-4 py-3 font-medium w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-mono tabular-nums font-medium text-slate-800">
                      <div>W{row.weekNumber}</div>
                      <input
                        type="text"
                        value={row.dateRange}
                        onChange={(e) => updateRow(row.id, { dateRange: e.target.value })}
                        className="mt-1 w-24 px-1.5 py-1 text-[11px] border border-slate-200 rounded text-slate-600"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={row.unit}
                        onChange={(e) => updateRow(row.id, { unit: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded text-slate-900 font-medium"
                      />
                    </td>
                    <td className="px-4 py-3 space-y-1.5">
                      <textarea
                        rows={2}
                        value={row.topics.join(', ')}
                        onChange={(e) =>
                          updateRow(row.id, {
                            topics: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded text-slate-800"
                      />
                      <input
                        type="text"
                        value={row.subtopics.join(', ')}
                        onChange={(e) =>
                          updateRow(row.id, {
                            subtopics: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="Subtopics..."
                        className="w-full px-2 py-1 border border-slate-200 rounded text-[11px] text-slate-500"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        step="0.5"
                        value={row.readingHours}
                        onChange={(e) =>
                          updateRow(row.id, { readingHours: Number(e.target.value) })
                        }
                        className="w-20 px-2 py-1.5 font-mono tabular-nums border border-slate-200 rounded"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={row.complexity}
                        onChange={(e) =>
                          updateRow(row.id, {
                            complexity: e.target.value as SyllabusWeek['complexity'],
                          })
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white"
                      >
                        <option value="Introductory">Introductory</option>
                        <option value="Moderate">Moderate</option>
                        <option value="High">High</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={row.notes}
                        onChange={(e) => updateRow(row.id, { notes: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-200 rounded text-slate-600"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteRow(row.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        title="Remove week"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
