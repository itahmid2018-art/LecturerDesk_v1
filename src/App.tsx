import {
  BookOpen,
  ClipboardCheck,
  Clock,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageSquare,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CreateCourseModal } from './components/CreateCourseModal';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { OverviewDashboard } from './components/OverviewDashboard';
import { QuickActionsMenu } from './components/QuickActionsMenu';
import { RagChatDrawer } from './components/RagChatDrawer';
import { RagLibraryView } from './components/RagLibraryView';
import { AssignmentsView } from './components/workflows/AssignmentsView';
import { ClassActivitiesView } from './components/workflows/ClassActivitiesView';
import { ClassTestView } from './components/workflows/ClassTestView';
import { CourseOutcomesView } from './components/workflows/CourseOutcomesView';
import { LessonPlanView } from './components/workflows/LessonPlanView';
import { QuestionPaperView } from './components/workflows/QuestionPaperView';
import { QuizView } from './components/workflows/QuizView';
import { SyllabusDivisionView } from './components/workflows/SyllabusDivisionView';
import { WorkDiaryView } from './components/workflows/WorkDiaryView';
import { api, type VectorMetadata } from './lib/api';
import type {
  Course,
  CourseSummary,
  GlobalSearchResult,
  RagChatMessage,
  WorkflowTab,
} from './types';

const TAB_LABELS: Record<WorkflowTab, string> = {
  overview: 'Overview & Tracker',
  rag: 'RAG Vector Library',
  syllabus: '1. Syllabus Division',
  'class-test': '2. Class Test',
  assignments: '3. Class Assignments',
  'work-diary': '4. Work Diary',
  'lesson-plan': '5. Lesson Plan',
  clos: '6. Course Outcomes',
  activities: '7. Class Activities',
  'question-paper': '8. Question Papers',
  quiz: '9. Quiz',
};

export default function App() {
  const [summaries, setSummaries] = useState<CourseSummary[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string>('');
  const [activeCourse, setActiveCourse] = useState<Course | null>(null);
  const [vectors, setVectors] = useState<VectorMetadata[]>([]);
  const [activeTab, setActiveTab] = useState<WorkflowTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatByCourse, setChatByCourse] = useState<Record<string, RagChatMessage[]>>({});

  const loadCourseDetail = useCallback(async (courseId: string) => {
    const res = await api.getCourse(courseId);
    setActiveCourse(res.course);
    setVectors(res.vectors);
  }, []);

  const refreshAll = useCallback(
    async (preferredCourseId?: string) => {
      try {
        setError(null);
        const list = await api.listCourses();
        setSummaries(list.courses);
        const targetId =
          preferredCourseId ||
          (list.courses.some((c) => c.id === activeCourseId)
            ? activeCourseId
            : list.courses[0]?.id || '');

        setActiveCourseId(targetId);
        if (targetId) {
          await loadCourseDetail(targetId);
        } else {
          setActiveCourse(null);
          setVectors([]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load courses.');
      } finally {
        setLoading(false);
      }
    },
    [activeCourseId, loadCourseDetail]
  );

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectCourse = async (courseId: string) => {
    setActiveCourseId(courseId);
    setMobileMenuOpen(false);
    await loadCourseDetail(courseId);
  };

  const handleCourseCreated = async (payload: {
    code: string;
    title: string;
    department: string;
    semester: string;
    totalWeeks: number;
    daysPerWeek: number;
    holidays: string;
    accreditationStandard: string;
  }) => {
    const res = await api.createCourse(payload);
    await refreshAll(res.course.id);
    setActiveTab('rag');
  };

  const handleCourseUpdated = async (updatedCourse: Course) => {
    setActiveCourse(updatedCourse);
    const [listRes, detailRes] = await Promise.all([
      api.listCourses(),
      api.getCourse(updatedCourse.id),
    ]);
    setSummaries(listRes.courses);
    setVectors(detailRes.vectors);
  };

  const handleDeleteActiveCourse = async () => {
    if (!activeCourse) return;
    await api.deleteCourse(activeCourse.id);
    await refreshAll();
  };

  const handleGlobalSearchResult = async (result: GlobalSearchResult) => {
    if (result.courseId && result.courseId !== activeCourseId) {
      setActiveCourseId(result.courseId);
      await loadCourseDetail(result.courseId);
    }
    setFocusedItemId(result.itemId ?? null);
    setActiveTab(result.targetTab);
    setMobileMenuOpen(false);
  };

  const navWorkflows: Array<{
    id: WorkflowTab;
    label: string;
    icon: typeof BookOpen;
    count?: number;
  }> = [
    {
      id: 'syllabus',
      label: '1. Syllabus Division',
      icon: FileSpreadsheet,
      count: activeCourse?.syllabusDivision.length,
    },
    {
      id: 'class-test',
      label: '2. Class Test',
      icon: ClipboardCheck,
      count: activeCourse?.classTests.length,
    },
    {
      id: 'assignments',
      label: '3. Class Assignments',
      icon: FileText,
      count: activeCourse?.assignments.length,
    },
    {
      id: 'work-diary',
      label: '4. Work Diary',
      icon: Clock,
      count: activeCourse?.workDiary.filter((w) => w.status === 'Completed').length,
    },
    {
      id: 'lesson-plan',
      label: '5. Lesson Plan',
      icon: Layers,
      count: activeCourse?.lessonPlans.length,
    },
    {
      id: 'clos',
      label: '6. Course Outcomes',
      icon: GraduationCap,
      count: activeCourse?.clos.length,
    },
    {
      id: 'activities',
      label: '7. Class Activities',
      icon: Users,
      count: activeCourse?.activities.length,
    },
    {
      id: 'question-paper',
      label: '8. Question Papers',
      icon: BookOpen,
      count: activeCourse?.questionPapers.length,
    },
    {
      id: 'quiz',
      label: '9. Quiz',
      icon: ListChecks,
      count: activeCourse?.quizzes.length,
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Course Switcher */}
      <div className="p-4 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Active Course</span>
          {activeCourse && (
            <button
              type="button"
              onClick={handleDeleteActiveCourse}
              className="p-1 text-slate-400 hover:text-red-600 rounded"
              title="Delete course"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {summaries.length > 0 ? (
          <select
            value={activeCourseId}
            onChange={(e) => handleSelectCourse(e.target.value)}
            className="w-full px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
          >
            {summaries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.title}
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="w-full px-3 py-2 text-xs font-medium border border-dashed border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
          >
            + Add your first course
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('overview');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${
              activeTab === 'overview'
                ? 'bg-[#1E3A8A] text-white font-medium'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="truncate">Overview & Tracker</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('rag');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${
              activeTab === 'rag'
                ? 'bg-[#1E3A8A] text-white font-medium'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Database className="w-4 h-4 shrink-0" />
              <span className="truncate">RAG Vector Library</span>
            </span>
            <span
              className={`font-mono text-xs tabular-nums ${
                activeTab === 'rag' ? 'text-blue-100' : 'text-slate-400'
              }`}
            >
              {vectors.length}
            </span>
          </button>
        </div>

        <div className="space-y-1">
          <div className="px-3 text-xs font-medium text-slate-400">
            Faculty Workflows
          </div>
          {navWorkflows.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${
                  isActive
                    ? 'bg-[#1E3A8A] text-white font-medium'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ml-2 shrink-0 ${
                      isActive ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA]">
      {/* Top Bar Contract: clean single-row header with global RAG search */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-4 lg:gap-6">
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            FacultyDesk
          </a>
          {activeCourse && (
            <span className="hidden xl:inline text-xs text-slate-500 truncate max-w-xs">
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-mono text-slate-700">{activeCourse.code}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span>{TAB_LABELS[activeTab]}</span>
            </span>
          )}
        </div>

        <GlobalSearchBar
          activeCourseId={activeCourseId}
          coursesCount={summaries.length}
          onSelectResult={handleGlobalSearchResult}
        />

        <div className="flex items-center gap-6 shrink-0">
          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rag')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              RAG Index
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('work-diary')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Work Diary
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('clos')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              CLOs
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Course</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-40 lg:hidden flex">
            <div className="w-72 bg-white border-r border-slate-200 h-full shadow-xl">
              {renderSidebarContent()}
            </div>
            <div
              className="flex-1 bg-slate-900/30"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Main Workspace Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
          {error && (
            <div className="mb-6 p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              <div className="h-36 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : !activeCourse ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto mt-8 space-y-4">
              <GraduationCap className="w-10 h-10 text-[#1E3A8A] mx-auto" />
              <h1 className="text-2xl font-semibold text-slate-900">
                Welcome to FacultyDesk
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Create your first university course to ingest syllabus documents into the RAG vector database and run all 9 teaching workflows—from weekly syllabus pacing and work diaries to exams and quizzes.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Course</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewDashboard
                  course={activeCourse}
                  vectors={vectors}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'rag' && (
                <RagLibraryView
                  course={activeCourse}
                  vectors={vectors}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'syllabus' && (
                <SyllabusDivisionView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'class-test' && (
                <ClassTestView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'assignments' && (
                <AssignmentsView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'work-diary' && (
                <WorkDiaryView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'lesson-plan' && (
                <LessonPlanView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                  focusedId={focusedItemId}
                />
              )}
              {activeTab === 'clos' && (
                <CourseOutcomesView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'activities' && (
                <ClassActivitiesView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
              {activeTab === 'question-paper' && (
                <QuestionPaperView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                  focusedId={focusedItemId}
                />
              )}
              {activeTab === 'quiz' && (
                <QuizView
                  course={activeCourse}
                  onCourseUpdated={handleCourseUpdated}
                />
              )}
            </>
          )}
        </main>
      </div>

      <div className="no-print fixed bottom-5 right-5 z-40 flex items-end gap-2.5">
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm font-medium shadow-md hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap"
        >
          <MessageSquare className="w-4 h-4 text-[#1E3A8A] shrink-0" />
          <span>RAG Chat</span>
        </button>

        <QuickActionsMenu
          embedded
          hasActiveCourse={Boolean(activeCourse)}
          activeCourseCode={activeCourse?.code}
          onNavigate={(tab) => {
            setFocusedItemId(null);
            setActiveTab(tab);
          }}
          onNewCourse={() => setCreateOpen(true)}
        />
      </div>

      <RagChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        course={activeCourse}
        activeFeature={activeTab}
        featureLabel={TAB_LABELS[activeTab]}
        messages={activeCourse ? chatByCourse[activeCourse.id] ?? [] : []}
        onMessagesChange={(courseId, nextMessages) =>
          setChatByCourse((prev) => ({ ...prev, [courseId]: nextMessages }))
        }
      />

      <CreateCourseModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCourseCreated}
      />
    </div>
  );
}
