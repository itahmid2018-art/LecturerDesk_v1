import { BookOpen, FileText, Layers, Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { GlobalSearchResult, RagSourceCategory } from '../types';

interface GlobalSearchBarProps {
  activeCourseId: string;
  coursesCount: number;
  onSelectResult: (result: GlobalSearchResult) => void;
}

const CATEGORY_LABELS: Record<'all' | RagSourceCategory, string> = {
  all: 'All',
  syllabus: 'Syllabus',
  'lesson-plan': 'Lesson Plans',
  'question-paper': 'Question Papers',
};

export function GlobalSearchBar({
  activeCourseId,
  coursesCount,
  onSelectResult,
}: GlobalSearchBarProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | RagSourceCategory>('all');
  const [scopeAllCourses, setScopeAllCourses] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(
    async (
      searchQuery: string,
      targetCategory: 'all' | RagSourceCategory,
      allCourses: boolean
    ) => {
      const trimmed = searchQuery.trim();
      if (trimmed.length < 2) {
        setResults([]);
        setHasSearched(false);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await api.globalSearch({
          query: trimmed,
          courseId: !allCourses && activeCourseId ? activeCourseId : undefined,
          category: targetCategory,
          topK: 8,
        });
        setResults(res.results);
        setHasSearched(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed.');
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [activeCourseId]
  );

  // Debounced search as user types (3+ chars)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      if (trimmed.length === 0) {
        setResults([]);
        setHasSearched(false);
        setError(null);
      }
      return;
    }
    const timer = setTimeout(() => {
      runSearch(trimmed, category, scopeAllCourses);
    }, 400);
    return () => clearTimeout(timer);
  }, [query, category, scopeAllCourses, runSearch]);

  // Global keyboard shortcut (Cmd/Ctrl+K) & Escape to close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close popover when clicking outside
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setOpen(true);
    runSearch(query, category, scopeAllCourses);
  };

  const renderCategoryIcon = (cat: RagSourceCategory) => {
    if (cat === 'lesson-plan') {
      return <Layers className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />;
    }
    if (cat === 'question-paper') {
      return <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />;
    }
    return <FileText className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />;
  };

  return (
    <div ref={containerRef} className="relative flex-1 max-w-md min-w-0">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search syllabus, lesson plans, papers..."
          aria-label="Global RAG search across syllabus, lesson plans, and question papers"
          className="w-full pl-8 pr-16 py-1.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] transition-colors"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
              setHasSearched(false);
              setError(null);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 p-0.5 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="hidden lg:inline-block absolute right-2.5 text-[11px] font-mono text-slate-400 pointer-events-none">
            ⌘K
          </span>
        )}
      </form>

      {open && (
        <div className="absolute left-0 right-0 sm:w-[480px] lg:w-[540px] mt-2 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
          {/* Interactive Filter Controls */}
          <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              {(['all', 'syllabus', 'lesson-plan', 'question-paper'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      category === cat
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                )
              )}
            </div>

            {coursesCount > 1 && (
              <button
                type="button"
                onClick={() => setScopeAllCourses((v) => !v)}
                className="text-xs font-medium text-slate-600 hover:text-[#1E3A8A] whitespace-nowrap shrink-0"
              >
                {scopeAllCourses ? 'Scope: All Courses' : 'Scope: Active Course'}
              </button>
            )}
          </div>

          {/* Results Body */}
          <div className="max-h-96 overflow-y-auto">
            {error ? (
              <div className="p-4 text-xs text-red-700 bg-red-50">{error}</div>
            ) : loading ? (
              <div className="p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1E3A8A]" />
                  <span>Searching RAG vector index...</span>
                </div>
                <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : query.trim().length < 2 ? (
              <div className="p-5 text-xs text-slate-500 text-center">
                Type at least 2 characters and press Enter to search across indexed syllabus documents, lesson plans, and question papers.
              </div>
            ) : hasSearched && results.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">
                No matching chunks found in the RAG vector database for &ldquo;{query.trim()}&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectResult(item);
                      setOpen(false);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors block"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderCategoryIcon(item.sourceCategory)}
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {item.docTitle}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-[#1E3A8A] font-medium shrink-0">
                        {(item.score * 100).toFixed(1)}%
                      </span>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{CATEGORY_LABELS[item.sourceCategory]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">{item.courseCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[260px]">{item.unitHint}</span>
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {item.text}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
