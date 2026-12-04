import { Eye, EyeOff, FileDown, Printer, RefreshCw, Save, Shuffle, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportWordDoc, printDocument } from '../../lib/exportUtils';
import type { Course, QuestionPaper, TestQuestion } from '../../types';
import { RagCitations } from '../RagCitations';

interface QuestionPaperViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
  focusedId?: string | null;
}

export function QuestionPaperView({
  course,
  onCourseUpdated,
  focusedId,
}: QuestionPaperViewProps) {
  const [examType, setExamType] = useState<'Midterm' | 'Final' | 'Supplementary'>('Final');
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [mcqCount, setMcqCount] = useState(10);
  const [mcqMarks, setMcqMarks] = useState(1);
  const [shortCount, setShortCount] = useState(5);
  const [shortMarks, setShortMarks] = useState(5);
  const [longCount, setLongCount] = useState(3);
  const [longMarks, setLongMarks] = useState(10);

  const [selectedId, setSelectedId] = useState<string>(
    focusedId || course.questionPapers[0]?.id || ''
  );
  const [draft, setDraft] = useState<QuestionPaper | null>(
    course.questionPapers.find((p) => p.id === focusedId) ||
      course.questionPapers[0] ||
      null
  );
  const [showKey, setShowKey] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenKey, setRegenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (focusedId && course.questionPapers.some((p) => p.id === focusedId)) {
      setSelectedId(focusedId);
    }
  }, [focusedId, course.questionPapers]);

  useEffect(() => {
    const found =
      course.questionPapers.find((p) => p.id === selectedId) ||
      course.questionPapers[0] ||
      null;
    setDraft(found);
    if (found && found.id !== selectedId) setSelectedId(found.id);
  }, [course.questionPapers, selectedId]);

  const computedTotal =
    mcqCount * mcqMarks + shortCount * shortMarks + longCount * longMarks;

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateQuestionPaper(course.id, {
        examType,
        durationMinutes,
        mcqCount,
        mcqMarks,
        shortCount,
        shortMarks,
        longCount,
        longMarks,
      });
      await onCourseUpdated(res.course);
      setSelectedId(res.paper.id);
      setDraft(res.paper);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate question paper.');
    } finally {
      setGenerating(false);
    }
  };

  const handleShuffleSections = () => {
    if (!draft) return;
    const shuffledSections = draft.sections.map((sec) => {
      const copy = [...sec.questions];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return {
        ...sec,
        questions: copy.map((q, idx) => ({ ...q, number: idx + 1 })),
      };
    });
    setDraft({ ...draft, sections: shuffledSections });
  };

  const handleAdjustDifficulty = async (
    sIdx: number,
    q: TestQuestion,
    targetDifficulty: 'Easy' | 'Medium' | 'Hard'
  ) => {
    if (!draft) return;
    setRegenKey(q.id);
    setError(null);
    try {
      const res = await api.regenerateQuestion(
        course.id,
        { ...q, difficulty: targetDifficulty },
        `Rewrite at ${targetDifficulty} difficulty level.`
      );
      const nextSections = draft.sections.map((sec, idx) =>
        idx === sIdx
          ? {
              ...sec,
              questions: sec.questions.map((item) =>
                item.id === q.id
                  ? { ...res.question, difficulty: targetDifficulty }
                  : item
              ),
            }
          : sec
      );
      const nextPaper = { ...draft, sections: nextSections };
      setDraft(nextPaper);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust difficulty.');
    } finally {
      setRegenKey(null);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateQuestionPaper(course.id, draft.id, draft);
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save question paper.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportWord = () => {
    if (!draft) return;
    const html = `
      <h1>${draft.title}</h1>
      <div class="meta">${course.code} — ${course.title} · ${course.department} · ${course.semester}<br/>Exam Type: ${draft.examType} · Duration: ${draft.durationMinutes} Minutes · Maximum Marks: ${draft.totalMarks}</div>
      ${draft.sections
        .map(
          (sec) => `
        <h2>${sec.name}</h2>
        <p><em>${sec.instructions}</em></p>
        ${sec.questions
          .map(
            (q, idx) => `
          <p><strong>Q${idx + 1}.</strong> ${q.question} <strong>[${q.marks} Marks · ${q.cloCode}]</strong></p>
          ${
            q.options.length > 0
              ? `<ul>${q.options
                  .map((o, oi) => `<li>${String.fromCharCode(65 + oi)}. ${o}</li>`)
                  .join('')}</ul>`
              : ''
          }
        `
          )
          .join('')}
      `
        )
        .join('')}
    `;
    exportWordDoc(`${course.code}-${draft.examType}-paper.doc`, draft.title, html);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            8. Question Paper Generator
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate balanced multi-unit exam papers with Section A (MCQ), Section B (Short), and Section C (Long) distributions.
          </p>
        </div>

        {draft && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShuffleSections}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Shuffle Questions</span>
            </button>
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showKey ? 'Hide Marking Key' : 'Show Marking Key'}</span>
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
              <span>Formatted PDF</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="no-print p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Blueprint Config */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Exam Type
            </label>
            <select
              value={examType}
              onChange={(e) =>
                setExamType(
                  e.target.value as 'Midterm' | 'Final' | 'Supplementary'
                )
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Midterm">Midterm</option>
              <option value="Final">Final</option>
              <option value="Supplementary">Supplementary</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Duration (m)
            </label>
            <input
              type="number"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Sec A: MCQ
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                min={0}
                value={mcqCount}
                onChange={(e) => setMcqCount(Number(e.target.value))}
                title="Count"
                className="w-1/2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={1}
                value={mcqMarks}
                onChange={(e) => setMcqMarks(Number(e.target.value))}
                title="Marks each"
                className="w-1/2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Sec B: Short
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                min={0}
                value={shortCount}
                onChange={(e) => setShortCount(Number(e.target.value))}
                title="Count"
                className="w-1/2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={1}
                value={shortMarks}
                onChange={(e) => setShortMarks(Number(e.target.value))}
                title="Marks each"
                className="w-1/2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Sec C: Long
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                min={0}
                value={longCount}
                onChange={(e) => setLongCount(Number(e.target.value))}
                title="Count"
                className="w-1/2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={1}
                value={longMarks}
                onChange={(e) => setLongMarks(Number(e.target.value))}
                title="Marks each"
                className="w-1/2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="col-span-2">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {generating ? 'Generating...' : `Generate (${computedTotal} Marks)`}
              </span>
            </button>
          </div>
        </div>

        {course.questionPapers.length > 0 && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs text-slate-500 shrink-0">Saved papers:</span>
              {course.questionPapers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    draft?.id === p.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p.examType} ({p.totalMarks}m)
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
                <span>{saving ? 'Saving...' : 'Save Paper'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Configure section counts and marks above to build a balanced multi-unit university question paper.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <RagCitations
            chunks={draft.retrievedChunks}
            label="Multi-Unit RAG Syllabus Coverage"
          />

          <div className="print-sheet bg-white border border-slate-200 rounded-xl p-8 space-y-6">
            <div className="text-center border-b border-slate-300 pb-5 space-y-1">
              <div className="text-xs font-mono text-slate-500">
                {course.department} · {course.semester}
              </div>
              <h2 className="text-xl font-semibold text-slate-900">{draft.title}</h2>
              <div className="text-sm text-slate-700">
                {course.code} — {course.title}
              </div>
              <div className="flex items-center justify-center gap-6 pt-2 text-xs font-mono tabular-nums text-slate-600">
                <span>Time Allowed: {draft.durationMinutes} Minutes</span>
                <span>Maximum Marks: {draft.totalMarks}</span>
              </div>
            </div>

            {draft.sections.map((sec, sIdx) => (
              <div key={sIdx} className="space-y-4">
                <div className="border-b border-slate-200 pb-2">
                  <h3 className="text-base font-semibold text-slate-900">{sec.name}</h3>
                  <p className="text-xs text-slate-500">{sec.instructions}</p>
                </div>

                <div className="divide-y divide-slate-200">
                  {sec.questions.map((q, qIdx) => (
                    <div key={q.id} className="py-4 first:pt-0 space-y-2">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 text-sm text-slate-900">
                          <span className="font-mono font-semibold mr-2">
                            Q{qIdx + 1}.
                          </span>
                          <span>{q.question}</span>
                          <span className="ml-2 font-mono text-xs text-slate-500 tabular-nums">
                            [{q.marks} Marks · {q.cloCode} · {q.topic}]
                          </span>
                        </div>

                        <div className="no-print flex items-center gap-1.5 shrink-0">
                          <select
                            value={q.difficulty}
                            disabled={regenKey === q.id}
                            onChange={(e) =>
                              handleAdjustDifficulty(
                                sIdx,
                                q,
                                e.target.value as 'Easy' | 'Medium' | 'Hard'
                              )
                            }
                            className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                          >
                            <option value="Easy">Easy</option>
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              handleAdjustDifficulty(sIdx, q, q.difficulty)
                            }
                            disabled={regenKey === q.id}
                            className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded"
                            title="Regenerate question"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                regenKey === q.id ? 'animate-spin' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-8 text-xs text-slate-700">
                          {q.options.map((opt, oi) => (
                            <div key={oi}>
                              <span className="font-mono mr-1.5">
                                {String.fromCharCode(65 + oi)}.
                              </span>
                              {opt}
                            </div>
                          ))}
                        </div>
                      )}

                      {showKey && (
                        <div className="ml-8 bg-slate-50 border border-slate-200 rounded p-2.5 text-xs text-slate-700">
                          <span className="font-semibold">Marking Key: </span>
                          {q.correctAnswer} — {q.explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
