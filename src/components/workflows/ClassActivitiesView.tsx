import { Check, FileDown, Printer, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportWordDoc, printDocument } from '../../lib/exportUtils';
import type { ClassActivity, Course } from '../../types';
import { RagCitations } from '../RagCitations';

interface ClassActivitiesViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

const ACTIVITY_TYPES: ClassActivity['activityType'][] = [
  'Group Discussion',
  'Case Study',
  'Live Quiz',
  'Mini-Project',
  'Debate',
];

export function ClassActivitiesView({
  course,
  onCourseUpdated,
}: ClassActivitiesViewProps) {
  const availableTopics = Array.from(
    new Set(course.syllabusDivision.flatMap((w) => w.topics))
  );
  const [topic, setTopic] = useState(availableTopics[0] || course.title);
  const [classSize, setClassSize] = useState(50);
  const [preferredTypes, setPreferredTypes] = useState<string[]>([
    'Group Discussion',
    'Case Study',
    'Debate',
  ]);

  const [selectedId, setSelectedId] = useState<string>(
    course.activities[0]?.id || ''
  );
  const [draft, setDraft] = useState<ClassActivity | null>(
    course.activities[0] || null
  );
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const found =
      course.activities.find((a) => a.id === selectedId) ||
      course.activities[0] ||
      null;
    setDraft(found);
    if (found && found.id !== selectedId) setSelectedId(found.id);
  }, [course.activities, selectedId]);

  const toggleType = (type: string) => {
    setPreferredTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const handleSuggest = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.suggestActivities(course.id, {
        topic,
        classSize,
        preferredTypes,
      });
      await onCourseUpdated(res.course);
      if (res.activities[0]) {
        setSelectedId(res.activities[0].id);
        setDraft(res.activities[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to suggest activities.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (override?: Partial<ClassActivity>) => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateActivity(course.id, draft.id, {
        ...draft,
        ...override,
      });
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save activity.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportWord = () => {
    if (!draft) return;
    const html = `
      <h1>Class Activity Sheet: ${draft.title}</h1>
      <div class="meta">${course.code} · Topic: ${draft.topic} · Format: ${draft.activityType} · Class Size: ${draft.classSize} students · Duration: ${draft.durationMinutes} mins</div>
      <h2>Step-by-Step Instructions</h2>
      <ol>${draft.instructions.map((s) => `<li>${s}</li>`).join('')}</ol>
      <h2>Materials Needed</h2>
      <ul>${draft.materials.map((m) => `<li>${m}</li>`).join('')}</ul>
      <h2>Expected Learning Outcomes</h2>
      <ul>${draft.expectedOutcomes.map((o) => `<li>${o}</li>`).join('')}</ul>
      <h2>Facilitation Tips</h2>
      <p>${draft.facilitationTips}</p>
    `;
    exportWordDoc(`${course.code}-${draft.title}.doc`, draft.title, html);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">7. Class Activities</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate 3 interactive classroom activity options tailored to your class size and export detailed facilitation sheets.
          </p>
        </div>

        {draft && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave({ selected: !draft.selected })}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
                draft.selected
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{draft.selected ? 'Selected for Class' : 'Mark Selected'}</span>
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

      {/* Generator */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Syllabus Topic
            </label>
            <input
              type="text"
              list="activity-topics"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="activity-topics">
              {availableTopics.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Class Size
            </label>
            <input
              type="number"
              min={5}
              max={500}
              value={classSize}
              onChange={(e) => setClassSize(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </div>

          <div className="sm:col-span-5 flex justify-end">
            <button
              type="button"
              onClick={handleSuggest}
              disabled={generating}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'Suggesting...' : 'Suggest 3 Activities'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-slate-500">Formats:</span>
          {ACTIVITY_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => toggleType(t)}
              className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
                preferredTypes.includes(t)
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Activity List + Detailed Sheet */}
      {course.activities.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Choose a topic and student count above to generate 3 classroom activity sheets.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="no-print lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {course.activities.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => setSelectedId(act.id)}
                className={`w-full px-4 py-3.5 text-left transition-colors ${
                  draft?.id === act.id ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{act.activityType}</span>
                  <span className="font-mono tabular-nums">{act.durationMinutes} min</span>
                </div>
                <div className="text-sm font-medium text-slate-900 mt-0.5">
                  {act.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">
                  {act.topic} {act.selected ? '· Selected' : ''}
                </div>
              </button>
            ))}
          </div>

          {draft && (
            <div className="lg:col-span-8 space-y-4">
              <RagCitations chunks={draft.retrievedChunks} />

              <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="flex-1">
                    <div className="text-xs font-mono text-slate-500">
                      {course.code} · {draft.activityType} · {draft.classSize} students ·{' '}
                      {draft.durationMinutes} mins
                    </div>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className="mt-1 text-xl font-semibold text-slate-900 w-full focus:outline-none focus:underline"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSave()}
                    disabled={saving}
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Sheet'}</span>
                  </button>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                    Step-by-Step Instructions
                  </h3>
                  <textarea
                    rows={5}
                    value={draft.instructions.join('\n')}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        instructions: e.target.value.split('\n').filter(Boolean),
                      })
                    }
                    className="w-full text-sm text-slate-700 border border-slate-200 rounded-lg p-3"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                      Materials Required
                    </h3>
                    <textarea
                      rows={3}
                      value={draft.materials.join('\n')}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          materials: e.target.value.split('\n').filter(Boolean),
                        })
                      }
                      className="w-full text-xs text-slate-700 border border-slate-200 rounded-lg p-3"
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                      Expected Outcomes
                    </h3>
                    <textarea
                      rows={3}
                      value={draft.expectedOutcomes.join('\n')}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          expectedOutcomes: e.target.value.split('\n').filter(Boolean),
                        })
                      }
                      className="w-full text-xs text-slate-700 border border-slate-200 rounded-lg p-3"
                    />
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                    Instructor Facilitation Tips
                  </h3>
                  <textarea
                    rows={2}
                    value={draft.facilitationTips}
                    onChange={(e) =>
                      setDraft({ ...draft, facilitationTips: e.target.value })
                    }
                    className="w-full text-sm text-slate-700 border border-slate-200 rounded-lg p-3"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
