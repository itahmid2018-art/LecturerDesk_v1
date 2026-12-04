import { Eye, EyeOff, FileDown, Printer, RefreshCw, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportWordDoc, printDocument } from '../../lib/exportUtils';
import type { ClassTest, Course, TestQuestion } from '../../types';
import { RagCitations } from '../RagCitations';

interface ClassTestViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

export function ClassTestView({ course, onCourseUpdated }: ClassTestViewProps) {
  const availableTopics = Array.from(
    new Set(course.syllabusDivision.flatMap((w) => w.topics))
  );

  const [topic, setTopic] = useState(availableTopics[0] || course.title);
  const [questionCount, setQuestionCount] = useState(5);
  const [questionTypes, setQuestionTypes] = useState('MCQ only');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [totalMarks, setTotalMarks] = useState(20);
  const [durationMinutes, setDurationMinutes] = useState(30);

  const [selectedTestId, setSelectedTestId] = useState<string>(
    course.classTests[0]?.id || ''
  );
  const [draftTest, setDraftTest] = useState<ClassTest | null>(
    course.classTests[0] || null
  );
  const [showKey, setShowKey] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const found =
      course.classTests.find((t) => t.id === selectedTestId) ||
      course.classTests[0] ||
      null;
    setDraftTest(found);
    if (found && found.id !== selectedTestId) {
      setSelectedTestId(found.id);
    }
  }, [course.classTests, selectedTestId]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateClassTest(course.id, {
        topic,
        questionCount,
        questionTypes,
        difficulty,
        totalMarks,
        durationMinutes,
      });
      await onCourseUpdated(res.course);
      setSelectedTestId(res.test.id);
      setDraftTest(res.test);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate class test.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateSingle = async (q: TestQuestion) => {
    if (!draftTest) return;
    setRegeneratingId(q.id);
    setError(null);
    try {
      const res = await api.regenerateQuestion(course.id, q);
      const updatedQuestions = draftTest.questions.map((item) =>
        item.id === q.id ? res.question : item
      );
      const nextTest = { ...draftTest, questions: updatedQuestions };
      setDraftTest(nextTest);
      const saved = await api.updateClassTest(course.id, draftTest.id, nextTest);
      await onCourseUpdated(saved.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate question.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const updateQuestionField = (qId: string, patch: Partial<TestQuestion>) => {
    if (!draftTest) return;
    setDraftTest({
      ...draftTest,
      questions: draftTest.questions.map((q) =>
        q.id === qId ? { ...q, ...patch } : q
      ),
    });
  };

  const handleSave = async () => {
    if (!draftTest) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateClassTest(course.id, draftTest.id, draftTest);
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save class test.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportWord = () => {
    if (!draftTest) return;
    const html = `
      <h1>${course.code}: ${draftTest.title}</h1>
      <div class="meta">${course.title} · Topic: ${draftTest.topic} · Duration: ${draftTest.durationMinutes} mins · Total Marks: ${draftTest.totalMarks}</div>
      ${draftTest.questions
        .map(
          (q, idx) => `
        <p><strong>Q${idx + 1}. (${q.marks} marks · ${q.type})</strong> ${q.question}</p>
        ${
          q.options.length > 0
            ? `<ul>${q.options
                .map((opt, oIdx) => `<li>${String.fromCharCode(65 + oIdx)}. ${opt}</li>`)
                .join('')}</ul>`
            : ''
        }
      `
        )
        .join('')}
      <h2>Answer Key & Explanations</h2>
      ${draftTest.questions
        .map(
          (q, idx) =>
            `<p><strong>Q${idx + 1}:</strong> ${q.correctAnswer}<br/><em>${q.explanation}</em></p>`
        )
        .join('')}
    `;
    exportWordDoc(`${course.code}-${draftTest.title}.doc`, draftTest.title, html);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">2. Class Test Generator</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate RAG-grounded class tests with answer keys, inline question editing, and single-item regeneration.
          </p>
        </div>

        {draftTest && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showKey ? 'Hide Key' : 'Show Key'}</span>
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

      {/* Config Panel */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Topic / Unit
            </label>
            <input
              type="text"
              list="class-test-topics"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="class-test-topics">
              {availableTopics.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Questions
            </label>
            <input
              type="number"
              min={1}
              max={25}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Format
            </label>
            <select
              value={questionTypes}
              onChange={(e) => setQuestionTypes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="MCQ only">MCQ only</option>
              <option value="Short Answer only">Short Answer only</option>
              <option value="Long Answer only">Long Answer only</option>
              <option value="Mixed (MCQ + Short + Long)">Mixed (MCQ + Short + Long)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Difficulty & Marks
            </label>
            <div className="flex gap-2">
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')
                }
                className="flex-1 px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
              <input
                type="number"
                min={5}
                value={totalMarks}
                onChange={(e) => setTotalMarks(Number(e.target.value))}
                title="Total Marks"
                className="w-16 px-2 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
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
              <span>{generating ? 'Generating...' : 'Generate Test'}</span>
            </button>
          </div>
        </div>

        {course.classTests.length > 0 && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs text-slate-500 shrink-0">Saved tests:</span>
              {course.classTests.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTestId(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    draftTest?.id === t.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t.title}
                </button>
              ))}
            </div>
            {draftTest && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Edits'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Test Preview & Editor */}
      {!draftTest ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Configure your test parameters above and click Generate Test to retrieve syllabus chunks and author questions.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <RagCitations chunks={draftTest.retrievedChunks} />

          <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500 font-mono">
                  {course.code} · {course.department} · {course.semester}
                </div>
                <input
                  type="text"
                  value={draftTest.title}
                  onChange={(e) =>
                    setDraftTest({ ...draftTest, title: e.target.value })
                  }
                  className="text-xl font-semibold text-slate-900 w-full bg-transparent focus:outline-none focus:underline"
                />
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                {draftTest.durationMinutes} mins · {draftTest.totalMarks} marks ·{' '}
                {draftTest.difficulty}
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {draftTest.questions.map((q, idx) => (
                <div key={q.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                        <span className="font-semibold text-slate-900">Q{idx + 1}</span>
                        <span>·</span>
                        <span>{q.type}</span>
                        <span>·</span>
                        <span>{q.cloCode}</span>
                        <span>·</span>
                        <span>{q.marks} marks</span>
                      </div>
                      <textarea
                        rows={2}
                        value={q.question}
                        onChange={(e) =>
                          updateQuestionField(q.id, { question: e.target.value })
                        }
                        className="w-full text-sm text-slate-900 font-medium border border-transparent hover:border-slate-200 focus:border-slate-300 rounded p-1.5 -ml-1.5 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRegenerateSingle(q)}
                      disabled={regeneratingId === q.id}
                      className="no-print inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 shrink-0"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          regeneratingId === q.id ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Re-generate</span>
                    </button>
                  </div>

                  {q.options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-4">
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2 text-sm">
                          <span className="font-mono text-xs text-slate-500 w-5">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...q.options];
                              nextOpts[optIdx] = e.target.value;
                              updateQuestionField(q.id, { options: nextOpts });
                            }}
                            className="flex-1 px-2 py-1 text-sm text-slate-800 border border-slate-200 rounded"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {showKey && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                      <div className="text-slate-900">
                        <span className="font-semibold">Answer: </span>
                        {q.correctAnswer}
                      </div>
                      <div className="text-slate-600">
                        <span className="font-medium">Explanation: </span>
                        {q.explanation}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
