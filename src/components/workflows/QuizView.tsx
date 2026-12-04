import { CheckCircle2, Download, Play, Printer, RotateCcw, Send, Sparkles, Timer, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { exportCanvasJson, exportMoodleGift, printDocument } from '../../lib/exportUtils';
import type { Course, CourseQuiz } from '../../types';
import { RagCitations } from '../RagCitations';

interface QuizViewProps {
  course: Course;
  onCourseUpdated: (course: Course) => Promise<void>;
}

export function QuizView({ course, onCourseUpdated }: QuizViewProps) {
  const availableTopics = Array.from(
    new Set(course.syllabusDivision.flatMap((w) => w.topics))
  );
  const [topic, setTopic] = useState(availableTopics[0] || course.title);
  const [questionCount, setQuestionCount] = useState(10);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [timerPerQuestionSec, setTimerPerQuestionSec] = useState(30);
  const [instantFeedback, setInstantFeedback] = useState(true);

  const [selectedId, setSelectedId] = useState<string>(course.quizzes[0]?.id || '');
  const [draft, setDraft] = useState<CourseQuiz | null>(course.quizzes[0] || null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive Quiz Player State
  const [playing, setPlaying] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const found =
      course.quizzes.find((q) => q.id === selectedId) || course.quizzes[0] || null;
    setDraft(found);
    if (found && found.id !== selectedId) setSelectedId(found.id);
    setPlaying(false);
    setFinished(false);
  }, [course.quizzes, selectedId]);

  useEffect(() => {
    if (!playing || finished || !draft) return;
    if (secondsLeft <= 0) {
      if (currentIdx + 1 < draft.questions.length) {
        setCurrentIdx((i) => i + 1);
        setSecondsLeft(draft.timerPerQuestionSec);
      } else {
        setFinished(true);
      }
      return;
    }
    const timer = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [playing, finished, secondsLeft, currentIdx, draft]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateQuiz(course.id, {
        topic,
        questionCount,
        difficulty,
        timerPerQuestionSec,
        instantFeedback,
      });
      await onCourseUpdated(res.course);
      setSelectedId(res.quiz.id);
      setDraft(res.quiz);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const togglePublish = async () => {
    if (!draft) return;
    try {
      const res = await api.updateQuiz(course.id, draft.id, {
        published: !draft.published,
      });
      await onCourseUpdated(res.course);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update quiz.');
    }
  };

  const startQuiz = () => {
    if (!draft) return;
    setAnswers({});
    setCurrentIdx(0);
    setSecondsLeft(draft.timerPerQuestionSec);
    setFinished(false);
    setPlaying(true);
  };

  const score = draft
    ? draft.questions.reduce(
        (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
        0
      )
    : 0;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">9. Interactive Quiz</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate timed quizzes with instant explanations, export to Moodle GIFT or Canvas, or launch live student mode.
          </p>
        </div>

        {draft && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={togglePublish}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
                draft.published
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{draft.published ? 'Published Web Quiz' : 'Publish Web Quiz'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportMoodleGift(draft)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Moodle GIFT</span>
            </button>
            <button
              type="button"
              onClick={() => exportCanvasJson(draft)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Canvas JSON</span>
            </button>
            <button
              type="button"
              onClick={printDocument}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Printable PDF</span>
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Topic / Chapter
            </label>
            <input
              type="text"
              list="quiz-topics"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="quiz-topics">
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
              min={2}
              max={25}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Difficulty & Timer
            </label>
            <div className="flex gap-2">
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')
                }
                className="flex-1 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
              <input
                type="number"
                min={10}
                value={timerPerQuestionSec}
                onChange={(e) => setTimerPerQuestionSec(Number(e.target.value))}
                title="Seconds per question"
                className="w-16 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Instant Feedback
            </label>
            <select
              value={instantFeedback ? 'yes' : 'no'}
              onChange={(e) => setInstantFeedback(e.target.value === 'yes')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="yes">Yes (Show rationale)</option>
              <option value="no">No (End summary)</option>
            </select>
          </div>

          <div>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'Generating...' : 'Generate Quiz'}</span>
            </button>
          </div>
        </div>

        {course.quizzes.length > 0 && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-xs text-slate-500 shrink-0">Saved quizzes:</span>
              {course.quizzes.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedId(q.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    draft?.id === q.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {q.title}
                </button>
              ))}
            </div>
            {draft && (
              <button
                type="button"
                onClick={playing ? () => setPlaying(false) : startQuiz}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{playing ? 'Exit Interactive Mode' : 'Launch Interactive Quiz'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Configure topic and timer settings above to generate a printable and LMS-ready quiz.
          </p>
        </div>
      ) : playing ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl mx-auto space-y-6">
          {!finished ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  Question {currentIdx + 1} of {draft.questions.length}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums font-semibold text-slate-900">
                  <Timer className="w-4 h-4 text-[#1E3A8A]" />
                  <span>{secondsLeft}s</span>
                </span>
              </div>

              <div className="space-y-4">
                <h2 className="text-lg font-medium text-slate-900">
                  {draft.questions[currentIdx].question}
                </h2>
                <div className="space-y-2.5">
                  {draft.questions[currentIdx].options.map((opt, optIdx) => {
                    const chosen = answers[currentIdx];
                    const isSelected = chosen === optIdx;
                    const isCorrect =
                      optIdx === draft.questions[currentIdx].correctIndex;
                    const reveal = draft.instantFeedback && chosen !== undefined;

                    let style =
                      'border-slate-200 hover:border-slate-400 bg-white text-slate-800';
                    if (reveal) {
                      if (isCorrect) {
                        style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                      } else if (isSelected) {
                        style = 'border-red-400 bg-red-50 text-red-900';
                      }
                    } else if (isSelected) {
                      style = 'border-[#1E3A8A] bg-blue-50/50 text-slate-900';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={reveal}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [currentIdx]: optIdx }))
                        }
                        className={`w-full text-left px-4 py-3 text-sm rounded-lg border transition-colors flex items-center justify-between ${style}`}
                      >
                        <span>
                          <span className="font-mono mr-2 text-xs text-slate-500">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {opt}
                        </span>
                        {reveal && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {reveal && isSelected && !isCorrect && (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {draft.instantFeedback && answers[currentIdx] !== undefined && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="font-semibold">Explanation: </span>
                    {draft.questions[currentIdx].explanation}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    if (currentIdx + 1 < draft.questions.length) {
                      setCurrentIdx((i) => i + 1);
                      setSecondsLeft(draft.timerPerQuestionSec);
                    } else {
                      setFinished(true);
                    }
                  }}
                  className="px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF]"
                >
                  {currentIdx + 1 < draft.questions.length
                    ? 'Next Question'
                    : 'Finish Quiz'}
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4 text-center py-4">
              <div className="text-xs font-mono text-slate-500">Quiz Complete</div>
              <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900">
                {score} / {draft.questions.length}
              </div>
              <p className="text-sm text-slate-600">
                Accuracy: {Math.round((score / draft.questions.length) * 100)}%
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={startQuiz}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlaying(false)}
                  className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
                >
                  Back to Review
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <RagCitations chunks={draft.retrievedChunks} />

          <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {course.code} · {draft.topic} · {draft.difficulty}
                </div>
                <h2 className="text-xl font-semibold text-slate-900">{draft.title}</h2>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                {draft.questions.length} MCQs · {draft.timerPerQuestionSec}s / question
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {draft.questions.map((q, idx) => (
                <div key={q.id} className="py-4 first:pt-0 space-y-2">
                  <div className="text-sm font-medium text-slate-900">
                    <span className="font-mono mr-2">Q{idx + 1}.</span>
                    {q.question}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-6 text-xs text-slate-700">
                    {q.options.map((opt, optIdx) => (
                      <div
                        key={optIdx}
                        className={
                          optIdx === q.correctIndex
                            ? 'font-semibold text-emerald-800'
                            : ''
                        }
                      >
                        <span className="font-mono mr-1.5">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        {opt}
                      </div>
                    ))}
                  </div>
                  <div className="no-print pl-6 text-xs text-slate-500">
                    Explanation: {q.explanation}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
