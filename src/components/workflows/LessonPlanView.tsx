import { Clock, FileDown, Plus, Printer, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportWordDoc, printDocument } from '../../lib/exportUtils';
import type { Course, LessonPlan, LessonSection } from '../../types';
import { RagCitations } from '../RagCitations';

interface LessonPlanViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
  focusedId?: string | null;
}

export function LessonPlanView({
  course,
  onCourseUpdated,
  focusedId,
}: LessonPlanViewProps) {
  const firstWeek = course.syllabusDivision[0];
  const [weekNumber, setWeekNumber] = useState<number>(firstWeek?.weekNumber || 1);
  const [topic, setTopic] = useState<string>(
    firstWeek?.topics[0] || course.title
  );
  const [totalMinutes, setTotalMinutes] = useState<number>(60);

  const [selectedId, setSelectedId] = useState<string>(
    focusedId || course.lessonPlans[0]?.id || ''
  );
  const [draft, setDraft] = useState<LessonPlan | null>(
    course.lessonPlans.find((lp) => lp.id === focusedId) ||
      course.lessonPlans[0] ||
      null
  );
  const [newResource, setNewResource] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (focusedId && course.lessonPlans.some((lp) => lp.id === focusedId)) {
      setSelectedId(focusedId);
    }
  }, [focusedId, course.lessonPlans]);

  useEffect(() => {
    const found =
      course.lessonPlans.find((lp) => lp.id === selectedId) ||
      course.lessonPlans[0] ||
      null;
    setDraft(found);
    if (found && found.id !== selectedId) setSelectedId(found.id);
  }, [course.lessonPlans, selectedId]);

  const handleWeekChange = (weekNum: number) => {
    setWeekNumber(weekNum);
    const match = course.syllabusDivision.find((w) => w.weekNumber === weekNum);
    if (match && match.topics.length > 0) {
      setTopic(match.topics.join(', '));
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateLessonPlan(course.id, {
        weekNumber,
        topic,
        totalMinutes,
      });
      await onCourseUpdated(res.course);
      setSelectedId(res.lessonPlan.id);
      setDraft(res.lessonPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate lesson plan.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateLessonPlan(course.id, draft.id, draft);
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lesson plan.');
    } finally {
      setSaving(false);
    }
  };

  const updateSection = (secId: string, patch: Partial<LessonSection>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      sections: draft.sections.map((s) =>
        s.id === secId ? { ...s, ...patch } : s
      ),
    });
  };

  const addResource = () => {
    if (!draft || !newResource.trim()) return;
    setDraft({
      ...draft,
      resources: [...draft.resources, newResource.trim()],
    });
    setNewResource('');
  };

  const allocatedMinutes =
    draft?.sections.reduce((acc, s) => acc + (Number(s.durationMinutes) || 0), 0) ?? 0;

  const handleExportWord = () => {
    if (!draft) return;
    const html = `
      <h1>Lesson Plan: ${draft.topic}</h1>
      <div class="meta">${course.code} · Week ${draft.weekNumber} · Duration: ${allocatedMinutes} mins</div>
      <h2>Learning Objectives (Bloom's)</h2>
      <ul>${draft.objectives.map((o) => `<li>${o}</li>`).join('')}</ul>
      <h2>Session Timeline</h2>
      <table>
        <thead><tr><th>Segment</th><th>Activity</th><th>Minutes</th><th>Instructional Content</th></tr></thead>
        <tbody>
          ${draft.sections
            .map(
              (s) =>
                `<tr><td>${s.title}</td><td>${s.activityType}</td><td>${s.durationMinutes}</td><td>${s.content}<br/><em>Notes: ${s.instructorNotes}</em></td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <h2>Worked Examples</h2>
      <ul>${draft.examples.map((ex) => `<li>${ex}</li>`).join('')}</ul>
      <h2>Summary & Homework</h2>
      <p><strong>Summary:</strong> ${draft.summary}</p>
      <p><strong>Assessment Check:</strong> ${draft.assessmentCheck}</p>
      <p><strong>Homework:</strong> ${draft.homework}</p>
      <h2>Teaching Resources</h2>
      <ul>${draft.resources.map((r) => `<li>${r}</li>`).join('')}</ul>
    `;
    exportWordDoc(`${course.code}-week-${draft.weekNumber}-lesson-plan.doc`, draft.topic, html);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            5. Lesson Plan Preparation
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Build timed lecture scripts from Syllabus Division topics with Bloom objectives, examples, and homework.
          </p>
        </div>

        {draft && (
          <div className="flex flex-wrap items-center gap-2">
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

      {/* Generator Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Syllabus Week
            </label>
            <select
              value={weekNumber}
              onChange={(e) => handleWeekChange(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {course.syllabusDivision.length > 0 ? (
                course.syllabusDivision.map((w) => (
                  <option key={w.id} value={w.weekNumber}>
                    Week {w.weekNumber}: {w.unit}
                  </option>
                ))
              ) : (
                Array.from({ length: course.totalWeeks }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    Week {n}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Lecture Topic
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Duration (mins)
            </label>
            <input
              type="number"
              min={15}
              max={180}
              value={totalMinutes}
              onChange={(e) => setTotalMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'Planning...' : 'Generate'}</span>
            </button>
          </div>
        </div>

        {course.lessonPlans.length > 0 && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs text-slate-500 shrink-0">Saved plans:</span>
              {course.lessonPlans.map((lp) => (
                <button
                  key={lp.id}
                  type="button"
                  onClick={() => setSelectedId(lp.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    draft?.id === lp.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  W{lp.weekNumber} · {lp.topic}
                </button>
              ))}
            </div>
            {draft && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Plan'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Select a week and topic above to generate a timed classroom lesson plan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <RagCitations chunks={draft.retrievedChunks} />

          <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {course.code} · Week {draft.weekNumber} Lesson Plan
                </div>
                <h2 className="text-xl font-semibold text-slate-900 mt-0.5">
                  {draft.topic}
                </h2>
              </div>
              <div className="inline-flex items-center gap-2 text-xs font-mono tabular-nums text-slate-700">
                <Clock className="w-4 h-4 text-slate-400" />
                <span>
                  {allocatedMinutes} / {draft.totalMinutes} mins allocated
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Learning Objectives (Bloom&apos;s Taxonomy)
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                {draft.objectives.map((obj, i) => (
                  <li key={i}>{obj}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Timed Instruction Blocks
              </h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {draft.sections.map((sec) => (
                  <div key={sec.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {sec.title}
                        </span>
                        <span className="text-xs text-slate-500">
                          · {sec.activityType}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                        <input
                          type="number"
                          min={1}
                          value={sec.durationMinutes}
                          onChange={(e) =>
                            updateSection(sec.id, {
                              durationMinutes: Number(e.target.value),
                            })
                          }
                          className="w-16 px-2 py-1 border border-slate-300 rounded text-right"
                        />
                        <span className="text-slate-500">mins</span>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={sec.content}
                      onChange={(e) =>
                        updateSection(sec.id, { content: e.target.value })
                      }
                      className="w-full text-sm text-slate-700 border border-slate-200 rounded-lg p-2.5"
                    />
                    <div className="text-xs text-slate-500">
                      Instructor note: {sec.instructorNotes}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Worked Examples
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700">
                  {draft.examples.map((ex, i) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1">
                    Summary & Formative Check
                  </h3>
                  <p className="text-sm text-slate-700">{draft.summary}</p>
                  <p className="text-xs text-slate-600 mt-1.5">
                    <span className="font-semibold">Check: </span>
                    {draft.assessmentCheck}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1">
                    Homework Assignment
                  </h3>
                  <p className="text-sm text-slate-700">{draft.homework}</p>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Teaching Resources & References
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 mb-3">
                {draft.resources.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <div className="no-print flex gap-2 max-w-lg">
                <input
                  type="text"
                  value={newResource}
                  onChange={(e) => setNewResource(e.target.value)}
                  placeholder="Add textbook chapter, slide deck URL, or lab link..."
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={addResource}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Resource</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
