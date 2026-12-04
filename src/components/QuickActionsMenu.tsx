import {
  ClipboardCheck,
  Clock,
  Layers,
  ListChecks,
  Plus,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { WorkflowTab } from '../types';

interface QuickActionsMenuProps {
  hasActiveCourse: boolean;
  activeCourseCode?: string;
  onNavigate: (tab: WorkflowTab) => void;
  onNewCourse: () => void;
  embedded?: boolean;
}

interface QuickActionItem {
  id: string;
  label: string;
  hint: string;
  icon: typeof Zap;
  onTrigger: () => void;
}

export function QuickActionsMenu({
  hasActiveCourse,
  activeCourseCode,
  onNavigate,
  onNewCourse,
  embedded = false,
}: QuickActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const jumpToTab = (tab: WorkflowTab) => {
    setOpen(false);
    onNavigate(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const actions: QuickActionItem[] = hasActiveCourse
    ? [
        {
          id: 'generate-quiz',
          label: 'Generate New Quiz',
          hint: 'Timed MCQs & LMS export',
          icon: ListChecks,
          onTrigger: () => jumpToTab('quiz'),
        },
        {
          id: 'update-work-diary',
          label: 'Update Work Diary',
          hint: 'Log taught classes & gaps',
          icon: Clock,
          onTrigger: () => jumpToTab('work-diary'),
        },
        {
          id: 'create-lesson-plan',
          label: 'Prepare Lesson Plan',
          hint: 'Timed lecture blocks',
          icon: Layers,
          onTrigger: () => jumpToTab('lesson-plan'),
        },
        {
          id: 'generate-class-test',
          label: 'Generate Class Test',
          hint: 'RAG-grounded test & key',
          icon: ClipboardCheck,
          onTrigger: () => jumpToTab('class-test'),
        },
        {
          id: 'upload-syllabus',
          label: 'Upload Syllabus PDF',
          hint: 'Add to vector database',
          icon: Upload,
          onTrigger: () => jumpToTab('rag'),
        },
      ]
    : [
        {
          id: 'new-course',
          label: 'Create First Course',
          hint: 'Set up syllabus & workflows',
          icon: Plus,
          onTrigger: () => {
            setOpen(false);
            onNewCourse();
          },
        },
      ];

  return (
    <div
      ref={containerRef}
      className={
        embedded
          ? 'relative flex flex-col items-end gap-2.5'
          : 'no-print fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5'
      }
    >
      {open && (
        <div
          role="menu"
          aria-label="Quick Actions"
          className="w-72 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden transition-all duration-150 origin-bottom-right"
        >
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Quick Actions</span>
            {activeCourseCode && (
              <span className="font-mono text-[11px] text-slate-500">
                {activeCourseCode}
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {actions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={item.onTrigger}
                  className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-slate-100 transition-colors"
                >
                  <Icon className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{item.hint}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-[#1E3A8A] text-white text-sm font-medium shadow-md hover:bg-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap"
      >
        {open ? (
          <X className="w-4 h-4 shrink-0" />
        ) : (
          <Zap className="w-4 h-4 shrink-0" />
        )}
        <span>Quick Actions</span>
      </button>
    </div>
  );
}
