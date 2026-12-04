import { CheckCircle2, FileDown, Printer, Save, Send, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportWordDoc, printDocument } from '../../lib/exportUtils';
import type { ClassAssignment, Course } from '../../types';
import { RagCitations } from '../RagCitations';

interface AssignmentsViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

export function AssignmentsView({ course, onCourseUpdated }: AssignmentsViewProps) {
  const availableTopics = Array.from(
    new Set(course.syllabusDivision.flatMap((w) => w.topics))
  );
  const [topic, setTopic] = useState(availableTopics[0] || course.title);
  const [assignmentType, setAssignmentType] = useState<'Individual' | 'Group'>('Individual');
  const [wordCount, setWordCount] = useState(1200);
  const [deadline, setDeadline] = useState('2026-12-20');
  const [cloCode, setCloCode] = useState(course.clos[0]?.code || 'CLO-1');
  const [bloomLevel, setBloomLevel] = useState('Analyze');

  const [selectedId, setSelectedId] = useState<string>(
    course.assignments[0]?.id || ''
  );
  const [draft, setDraft] = useState<ClassAssignment | null>(
    course.assignments[0] || null
  );
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const found =
      course.assignments.find((a) => a.id === selectedId) ||
      course.assignments[0] ||
      null;
    setDraft(found);
    if (found && found.id !== selectedId) setSelectedId(found.id);
  }, [course.assignments, selectedId]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateAssignment(course.id, {
        topic,
        assignmentType,
        wordCount,
        deadline,
        cloCode,
        bloomLevel,
      });
      await onCourseUpdated(res.course);
      setSelectedId(res.assignment.id);
      setDraft(res.assignment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate assignment.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (override?: Partial<ClassAssignment>) => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const payload = { ...draft, ...override };
      const res = await api.updateAssignment(course.id, draft.id, payload);
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportWord = () => {
    if (!draft) return;
    const html = `
      <h1>${course.code}: ${draft.title}</h1>
      <div class="meta">${draft.assignmentType} Assignment · Word Count: ~${draft.wordCount} · Deadline: ${draft.deadline} · Outcome: ${draft.cloCode} (${draft.bloomLevel})</div>
      <h2>Assignment Brief</h2>
      <p>${draft.brief}</p>
      <h2>Instructions</h2>
      <ol>${draft.instructions.map((i) => `<li>${i}</li>`).join('')}</ol>
      <h2>Deliverables</h2>
      <ul>${draft.deliverables.map((d) => `<li>${d}</li>`).join('')}</ul>
      <h2>Grading Rubric</h2>
      <table>
        <thead><tr><th>Criterion</th><th>Weight</th><th>Exemplary</th><th>Proficient</th><th>Developing</th></tr></thead>
        <tbody>
          ${draft.rubric
            .map(
              (r) =>
                `<tr><td>${r.criterion}</td><td>${r.weightPercent}%</td><td>${r.exemplary}</td><td>${r.proficient}</td><td>${r.developing}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
    exportWordDoc(`${course.code}-${draft.title}.doc`, draft.title, html);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">3. Class Assignments</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate Bloom-aligned assignment briefs with deliverables and weighted grading rubrics.
          </p>
        </div>

        {draft && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave({ published: !draft.published })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                draft.published
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {draft.published ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Published to Students</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Publish Brief</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Word</span>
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

      {/* Config */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
            <input
              type="text"
              list="assignment-topics"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="assignment-topics">
              {availableTopics.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
            <select
              value={assignmentType}
              onChange={(e) =>
                setAssignmentType(e.target.value as 'Individual' | 'Group')
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Individual">Individual</option>
              <option value="Group">Group</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Word Count & Due
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                step={100}
                value={wordCount}
                onChange={(e) => setWordCount(Number(e.target.value))}
                className="w-20 px-2 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="flex-1 px-2 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              CLO & Bloom Level
            </label>
            <div className="flex gap-2">
              <select
                value={cloCode}
                onChange={(e) => setCloCode(e.target.value)}
                className="w-24 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {course.clos.length > 0 ? (
                  course.clos.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code}
                    </option>
                  ))
                ) : (
                  <option value="CLO-1">CLO-1</option>
                )}
              </select>
              <select
                value={bloomLevel}
                onChange={(e) => setBloomLevel(e.target.value)}
                className="flex-1 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Apply">Apply</option>
                <option value="Analyze">Analyze</option>
                <option value="Evaluate">Evaluate</option>
                <option value="Create">Create</option>
              </select>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'Drafting...' : 'Generate Brief'}</span>
            </button>
          </div>
        </div>

        {course.assignments.length > 0 && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs text-slate-500 shrink-0">Saved assignments:</span>
              {course.assignments.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    draft?.id === a.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {a.title}
                </button>
              ))}
            </div>
            {draft && (
              <button
                type="button"
                onClick={() => handleSave()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Specify the target learning outcome and parameters above to generate a complete assignment brief and rubric.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <RagCitations chunks={draft.retrievedChunks} />

          <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                {course.code} · {draft.assignmentType} · ~{draft.wordCount} words · Due{' '}
                {draft.deadline} · {draft.cloCode} ({draft.bloomLevel})
              </div>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="mt-1 text-xl font-semibold text-slate-900 w-full focus:outline-none focus:underline"
              />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-slate-900 mb-2">
                Assignment Brief
              </h2>
              <textarea
                rows={4}
                value={draft.brief}
                onChange={(e) => setDraft({ ...draft, brief: e.target.value })}
                className="w-full text-sm text-slate-700 leading-relaxed border border-slate-200 rounded-lg p-3"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 mb-2">
                  Student Instructions
                </h2>
                <textarea
                  rows={5}
                  value={draft.instructions.join('\n')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      instructions: e.target.value.split('\n').filter(Boolean),
                    })
                  }
                  className="w-full text-xs text-slate-700 leading-relaxed border border-slate-200 rounded-lg p-3"
                />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 mb-2">
                  Required Deliverables
                </h2>
                <textarea
                  rows={5}
                  value={draft.deliverables.join('\n')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      deliverables: e.target.value.split('\n').filter(Boolean),
                    })
                  }
                  className="w-full text-xs text-slate-700 leading-relaxed border border-slate-200 rounded-lg p-3"
                />
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-slate-900 mb-2">
                Grading Rubric
              </h2>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Criterion</th>
                      <th className="px-3 py-2.5 font-medium w-20 text-right">Weight</th>
                      <th className="px-3 py-2.5 font-medium">Exemplary</th>
                      <th className="px-3 py-2.5 font-medium">Proficient</th>
                      <th className="px-3 py-2.5 font-medium">Developing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {draft.rubric.map((row) => (
                      <tr key={row.id} className="align-top">
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {row.criterion}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-right text-slate-700">
                          {row.weightPercent}%
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{row.exemplary}</td>
                        <td className="px-3 py-2.5 text-slate-600">{row.proficient}</td>
                        <td className="px-3 py-2.5 text-slate-600">{row.developing}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
