import { Check, Copy, Database, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api } from '../lib/api';
import type { Course, RagChatMessage, WorkflowTab } from '../types';
import { RagCitations } from './RagCitations';

interface RagChatDrawerProps {
  open: boolean;
  onClose: () => void;
  course: Course | null;
  activeFeature: WorkflowTab;
  featureLabel: string;
  messages: RagChatMessage[];
  onMessagesChange: (courseId: string, nextMessages: RagChatMessage[]) => void;
}

const FEATURE_PROMPTS: Record<WorkflowTab, string[]> = {
  overview: [
    'Summarize the main units and gaps in my current course setup.',
    'Which assessments should I create next based on the syllabus?',
  ],
  rag: [
    'List the core topics covered across my uploaded syllabus documents.',
    'Compare the depth of coverage between early and late units.',
  ],
  syllabus: [
    'Are the weekly reading hours balanced across all units?',
    'Suggest how to adjust pacing around scheduled holidays.',
  ],
  'class-test': [
    'Draft 3 challenging MCQ questions with 4 options from the core topics.',
    'Suggest a 10-mark short-answer question grounded in the syllabus.',
  ],
  assignments: [
    'Suggest a practical group project prompt aligned with our CLOs.',
    'Propose 4 weighted grading rubric criteria for this assignment.',
  ],
  'work-diary': [
    'Review my Partial or Not Done weeks and suggest a concrete makeup schedule.',
    'Draft a concise department progress summary from my work diary.',
  ],
  'lesson-plan': [
    'Suggest a 10-minute opening classroom hook for the current week topic.',
    'Give 2 worked examples I can walk through on the board.',
  ],
  clos: [
    'Check which syllabus units are missing mapped assessments.',
    'Suggest stronger Bloom Taxonomy action verbs for my CLOs.',
  ],
  activities: [
    'Adapt a syllabus topic into a 20-minute debate for 50 students.',
    'Suggest a quick case study prompt from our course readings.',
  ],
  'question-paper': [
    'Check if my current exam papers cover all syllabus units proportionally.',
    'Draft a 10-mark analytical synthesis question for Section C.',
  ],
  quiz: [
    'Write 3 quick multiple-choice check questions with 1-sentence explanations.',
    'Which syllabus concepts do students typically find hardest for quizzes?',
  ],
};

export function RagChatDrawer({
  open,
  onClose,
  course,
  activeFeature,
  featureLabel,
  messages,
  onMessagesChange,
}: RagChatDrawerProps) {
  const [documentScope, setDocumentScope] = useState<string>('all');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDocumentScope('all');
    setError(null);
  }, [course?.id]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => textareaRef.current?.focus(), 80);
    }
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sendPrompt = async (textToSend: string) => {
    if (!course) return;
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: RagChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      featureAtTime: activeFeature,
      createdAt: new Date().toISOString(),
    };

    const nextWithUser = [...messages, userMsg];
    onMessagesChange(course.id, nextWithUser);
    setInput('');
    setSending(true);
    setError(null);

    try {
      const res = await api.ragChat(course.id, {
        message: trimmed,
        activeFeature,
        documentScope,
        history: messages.map((m) => ({ role: m.role, content: m.content })),
      });

      const assistantMsg: RagChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        featureAtTime: activeFeature,
        retrievedChunks: res.retrievedChunks,
        createdAt: new Date().toISOString(),
      };
      onMessagesChange(course.id, [...nextWithUser, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate chat response.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendPrompt(input);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked in restricted frame
    }
  };

  const starterPrompts = FEATURE_PROMPTS[activeFeature] || FEATURE_PROMPTS.overview;

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/25 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        aria-label="Contextual RAG Chat"
        className="relative z-10 w-full sm:w-[460px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="w-4 h-4 text-[#1E3A8A] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Contextual RAG Assistant
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {course ? `${course.code} · ${featureLabel}` : 'No active course'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {course && messages.length > 0 && (
              <button
                type="button"
                onClick={() => onMessagesChange(course.id, [])}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Clear chat history"
                aria-label="Clear chat history"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Context & Document Scope Controls */}
        {course && (
          <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 shrink-0">
              <Database className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>Scope:</span>
            </div>
            <select
              value={documentScope}
              onChange={(e) => setDocumentScope(e.target.value)}
              aria-label="Document scope for RAG chat"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="all">All Indexed Sources (Syllabus, Plans, Exams)</option>
              <option value="syllabus">Syllabus Documents & Division Only</option>
              <option value="lesson-plan">Lesson Plans Only</option>
              <option value="question-paper">Question Papers Only</option>
              {course.documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  Doc: {doc.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!course ? (
            <div className="py-12 text-center text-sm text-slate-600">
              Create or select a course first to chat with your indexed syllabus documents and workflow context.
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-5 py-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Active Context: {featureLabel}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  Ask anything grounded in <span className="font-medium">{course.code}</span>{' '}
                  documents. Responses adapt automatically to the{' '}
                  <span className="font-medium">{featureLabel}</span> workspace you have open.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500">
                  Suggested for {featureLabel}
                </div>
                {starterPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendPrompt(prompt)}
                    className="w-full text-left px-3.5 py-2.5 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`space-y-2 ${msg.role === 'user' ? 'flex flex-col items-end' : ''}`}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[88%] rounded-xl px-4 py-2.5 bg-[#1E3A8A] text-white text-sm leading-relaxed">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">
                            Assistant · Context: {featureLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                          {msg.content}
                        </div>
                      </div>

                      {msg.retrievedChunks && msg.retrievedChunks.length > 0 && (
                        <RagCitations
                          chunks={msg.retrievedChunks}
                          label="Grounded Sources"
                        />
                      )}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="text-xs text-slate-500">
                    Retrieving chunks &amp; generating {featureLabel} response...
                  </div>
                  <div className="h-3 bg-slate-200 rounded w-3/4 animate-pulse" />
                  <div className="h-3 bg-slate-200 rounded w-1/2 animate-pulse" />
                </div>
              )}

              <div ref={endRef} />
            </>
          )}
        </div>

        {/* Prompt Suggestions Strip when chat is active */}
        {course && messages.length > 0 && (
          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/50 flex items-center gap-2 overflow-x-auto">
            {starterPrompts.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                disabled={sending}
                onClick={() => sendPrompt(prompt)}
                className="px-2.5 py-1 text-[11px] text-slate-600 bg-white border border-slate-200 rounded-md hover:border-slate-400 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 bg-white space-y-2"
        >
          {error && (
            <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              disabled={!course || sending}
              placeholder={
                course
                  ? `Ask about ${course.code} or ${featureLabel}...`
                  : 'Create a course to begin...'
              }
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={!course || sending || !input.trim()}
              className="inline-flex items-center justify-center h-10 px-4 rounded-lg bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#1E40AF] disabled:opacity-50 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
