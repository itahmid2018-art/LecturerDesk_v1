import { AlertTriangle, CheckCircle2, Download, Plus, Printer, Save, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportCsv, printDocument } from '../../lib/exportUtils';
import type { Course, CourseOutcome } from '../../types';

interface CourseOutcomesViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

const BLOOM_LEVELS: CourseOutcome['bloomLevel'][] = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
];

export function CourseOutcomesView({
  course,
  onCourseUpdated,
}: CourseOutcomesViewProps) {
  const [standard, setStandard] = useState(course.accreditationStandard || 'ABET');
  const [count, setCount] = useState(5);
  const [clos, setClos] = useState<CourseOutcome[]>(course.clos);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setClos(course.clos);
    setStandard(course.accreditationStandard || 'ABET');
  }, [course]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateClos(course.id, {
        accreditationStandard: standard,
        count,
      });
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate CLOs.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveClos(course.id, clos);
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save CLOs.');
    } finally {
      setSaving(false);
    }
  };

  const updateClo = (id: string, patch: Partial<CourseOutcome>) => {
    setClos((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const addClo = () => {
    const num = clos.length + 1;
    setClos((prev) => [
      ...prev,
      {
        id: `clo-${Date.now()}`,
        code: `CLO-${num}`,
        statement: 'Demonstrate mastery of core course principles.',
        bloomVerb: 'Demonstrate',
        bloomLevel: 'Apply',
        accreditationStandard: standard,
        mappedAssessments: [],
      },
    ]);
  };

  const deleteClo = (id: string) => {
    setClos((prev) => prev.filter((c) => c.id !== id));
  };

  const handleExportCsv = () => {
    exportCsv(
      `${course.code}-course-learning-outcomes.csv`,
      ['Code', 'Bloom Level', 'Action Verb', 'Outcome Statement', 'Accreditation', 'Mapped Assessments'],
      clos.map((c) => [
        c.code,
        c.bloomLevel,
        c.bloomVerb,
        c.statement,
        c.accreditationStandard,
        c.mappedAssessments.join('; ') || 'Unmapped',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            6. Course Learning Outcomes (CLOs)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Derive Bloom-aligned measurable outcomes from the syllabus and track assessment coverage automatically.
          </p>
        </div>

        {clos.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Matrix CSV</span>
            </button>
            <button
              type="button"
              onClick={printDocument}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="no-print p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Generator Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Accreditation Standard
            </label>
            <select
              value={standard}
              onChange={(e) => setStandard(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="ABET">ABET Engineering & Computing</option>
              <option value="NAAC / NBA">NAAC / NBA Outcome-Based Education</option>
              <option value="AACSB">AACSB Business Accreditation</option>
              <option value="QAA / Bologna">QAA / Bologna Framework</option>
              <option value="General University">General University Rubric</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Number of CLOs
            </label>
            <input
              type="number"
              min={3}
              max={8}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-4">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'Deriving CLOs...' : 'Generate CLOs from Syllabus'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* CLO Editor & Assessment Alignment Matrix */}
      {clos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            No CLOs defined yet. Upload a syllabus first and click Generate CLOs.
          </p>
        </div>
      ) : (
        <div className="print-sheet bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-sm font-semibold text-slate-900">
                CLO & Assessment Alignment Matrix
              </span>
              <span className="text-xs text-slate-500 ml-2">
                {course.code} · {standard}
              </span>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={addClo}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add CLO</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save CLOs'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium w-24">Code</th>
                  <th className="px-4 py-3 font-medium w-32">Bloom Level</th>
                  <th className="px-4 py-3 font-medium w-28">Action Verb</th>
                  <th className="px-4 py-3 font-medium">Measurable Outcome Statement</th>
                  <th className="px-4 py-3 font-medium w-60">Mapped Assessments</th>
                  <th className="no-print px-4 py-3 font-medium w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {clos.map((clo) => (
                  <tr key={clo.id} className="align-top">
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={clo.code}
                        onChange={(e) => updateClo(clo.id, { code: e.target.value })}
                        className="w-20 px-2 py-1 font-mono font-semibold text-slate-900 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={clo.bloomLevel}
                        onChange={(e) =>
                          updateClo(clo.id, {
                            bloomLevel: e.target.value as CourseOutcome['bloomLevel'],
                          })
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded bg-white"
                      >
                        {BLOOM_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={clo.bloomVerb}
                        onChange={(e) =>
                          updateClo(clo.id, { bloomVerb: e.target.value })
                        }
                        className="w-24 px-2 py-1 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <textarea
                        rows={2}
                        value={clo.statement}
                        onChange={(e) =>
                          updateClo(clo.id, { statement: e.target.value })
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded text-slate-800"
                      />
                    </td>
                    <td className="px-4 py-3">
                      {clo.mappedAssessments.length > 0 ? (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{clo.mappedAssessments.length} linked</span>
                          </div>
                          <ul className="text-[11px] text-slate-600 space-y-0.5">
                            {clo.mappedAssessments.map((m, idx) => (
                              <li key={idx}>· {m}</li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>No assessments linked yet</span>
                        </div>
                      )}
                    </td>
                    <td className="no-print px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteClo(clo.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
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
