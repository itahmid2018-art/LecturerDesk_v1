import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  Sparkles,
  Users,
} from 'lucide-react';
import type { Course, WorkflowTab } from '../types';
import type { VectorMetadata } from '../lib/api';

interface OverviewDashboardProps {
  course: Course;
  vectors: VectorMetadata[];
  onNavigate: (tab: WorkflowTab) => void;
}

export function OverviewDashboard({ course, vectors, onNavigate }: OverviewDashboardProps) {
  const diaryCompleted = course.workDiary.filter((w) => w.status === 'Completed').length;
  const diaryPartial = course.workDiary.filter((w) => w.status === 'Partial').length;
  const diaryNotDone = course.workDiary.filter((w) => w.status === 'Not Done').length;
  const unmappedClos = course.clos.filter((c) => c.mappedAssessments.length === 0).length;

  const workflows: Array<{
    id: WorkflowTab;
    num: string;
    title: string;
    subtitle: string;
    statusLabel: string;
    state: 'done' | 'attention' | 'pending';
    metric: string;
    icon: typeof BookOpen;
  }> = [
    {
      id: 'syllabus',
      num: '01',
      title: 'Syllabus Division',
      subtitle: 'Weekly pacing, reading hours, holiday buffer',
      statusLabel: course.syllabusDivision.length > 0 ? 'Divided' : 'Not started',
      state: course.syllabusDivision.length > 0 ? 'done' : 'pending',
      metric: `${course.syllabusDivision.length} / ${course.totalWeeks} weeks`,
      icon: FileSpreadsheet,
    },
    {
      id: 'class-test',
      num: '02',
      title: 'Class Test',
      subtitle: 'RAG-grounded MCQ, short & long tests',
      statusLabel: course.classTests.length > 0 ? 'Ready' : 'Not started',
      state: course.classTests.length > 0 ? 'done' : 'pending',
      metric: `${course.classTests.length} tests`,
      icon: ClipboardCheck,
    },
    {
      id: 'assignments',
      num: '03',
      title: 'Class Assignments',
      subtitle: 'Briefs, deliverables & weighted rubrics',
      statusLabel:
        course.assignments.some((a) => a.published)
          ? 'Published'
          : course.assignments.length > 0
            ? 'Drafted'
            : 'Not started',
      state: course.assignments.length > 0 ? 'done' : 'pending',
      metric: `${course.assignments.length} briefs`,
      icon: FileText,
    },
    {
      id: 'work-diary',
      num: '04',
      title: 'Work Diary',
      subtitle: 'Planned vs actual log & makeup plans',
      statusLabel:
        diaryPartial + diaryNotDone > 0
          ? `${diaryPartial + diaryNotDone} deviation(s)`
          : diaryCompleted > 0
            ? 'On schedule'
            : 'Pending sync',
      state:
        diaryPartial + diaryNotDone > 0
          ? 'attention'
          : diaryCompleted > 0
            ? 'done'
            : 'pending',
      metric: `${diaryCompleted} / ${course.workDiary.length} done`,
      icon: Clock,
    },
    {
      id: 'lesson-plan',
      num: '05',
      title: 'Lesson Plan',
      subtitle: 'Timed session blocks & homework checks',
      statusLabel: course.lessonPlans.length > 0 ? 'Active' : 'Not started',
      state: course.lessonPlans.length > 0 ? 'done' : 'pending',
      metric: `${course.lessonPlans.length} plans`,
      icon: Layers,
    },
    {
      id: 'clos',
      num: '06',
      title: 'Course Outcomes (CLOs)',
      subtitle: `Bloom mapping · ${course.accreditationStandard}`,
      statusLabel:
        course.clos.length === 0
          ? 'Not started'
          : unmappedClos > 0
            ? `${unmappedClos} unmapped`
            : 'Fully mapped',
      state:
        course.clos.length === 0
          ? 'pending'
          : unmappedClos > 0
            ? 'attention'
            : 'done',
      metric: `${course.clos.length} CLOs`,
      icon: GraduationCap,
    },
    {
      id: 'activities',
      num: '07',
      title: 'Class Activities',
      subtitle: 'Interactive discussions, debates & case sheets',
      statusLabel: course.activities.length > 0 ? 'Curated' : 'Not started',
      state: course.activities.length > 0 ? 'done' : 'pending',
      metric: `${course.activities.length} sheets`,
      icon: Users,
    },
    {
      id: 'question-paper',
      num: '08',
      title: 'Question Papers',
      subtitle: 'Balanced midterm & final exam papers',
      statusLabel: course.questionPapers.length > 0 ? 'Prepared' : 'Not started',
      state: course.questionPapers.length > 0 ? 'done' : 'pending',
      metric: `${course.questionPapers.length} papers`,
      icon: BookOpen,
    },
    {
      id: 'quiz',
      num: '09',
      title: 'Quiz',
      subtitle: 'Timed web quizzes, Moodle GIFT & Canvas',
      statusLabel:
        course.quizzes.some((q) => q.published)
          ? 'Published'
          : course.quizzes.length > 0
            ? 'Drafted'
            : 'Not started',
      state: course.quizzes.length > 0 ? 'done' : 'pending',
      metric: `${course.quizzes.length} quizzes`,
      icon: ListChecks,
    },
  ];

  const completedWorkflowsCount = workflows.filter((w) => w.state === 'done').length;

  // Determine recommended next action
  let nextAction: { label: string; description: string; tab: WorkflowTab } = {
    label: 'Upload Syllabus to Vector Database',
    description:
      'Ingest your course syllabus PDF or text so Gemini embeddings power RAG retrieval across all 9 workflows.',
    tab: 'rag',
  };
  if (course.documents.length > 0 && course.syllabusDivision.length === 0) {
    nextAction = {
      label: 'Generate Weekly Syllabus Division',
      description: `Distribute indexed topics across ${course.totalWeeks} weeks and initialize your Work Diary.`,
      tab: 'syllabus',
    };
  } else if (course.syllabusDivision.length > 0 && course.clos.length === 0) {
    nextAction = {
      label: 'Define Course Learning Outcomes',
      description: `Derive measurable Bloom's Taxonomy CLOs aligned with ${course.accreditationStandard}.`,
      tab: 'clos',
    };
  } else if (diaryPartial + diaryNotDone > 0) {
    nextAction = {
      label: 'Review Work Diary Deviations',
      description: `${diaryPartial + diaryNotDone} week(s) marked partial or incomplete. Generate AI makeup plans.`,
      tab: 'work-diary',
    };
  } else if (course.syllabusDivision.length > 0) {
    nextAction = {
      label: 'Prepare Next Lesson Plan or Assessment',
      description: 'All foundational course structures are indexed. Create lesson plans, tests, or exam papers.',
      tab: 'lesson-plan',
    };
  }

  return (
    <div className="space-y-8">
      {/* Course Hero Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">{course.code}</span>
              <span aria-hidden="true">·</span>
              <span>{course.department}</span>
              <span aria-hidden="true">·</span>
              <span>{course.semester}</span>
              <span aria-hidden="true">·</span>
              <span>{course.accreditationStandard}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {course.title}
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Unified faculty workspace tracking syllabus indexing, weekly teaching execution, learning outcomes, and assessments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('rag')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4 text-[#1E3A8A]" />
              <span>RAG Library ({vectors.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(nextAction.tab)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
            >
              <span>{nextAction.label}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-column KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-200">
          <div>
            <div className="text-xs text-slate-500">RAG Vector Chunks</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {vectors.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {course.documents.length} source document(s)
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Workflow Coverage</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {completedWorkflowsCount} / 9
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Active faculty modules</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Syllabus Pacing</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {diaryCompleted} / {course.syllabusDivision.length || course.totalWeeks}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Weeks completed in diary</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">CLO Alignment</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {course.clos.length - unmappedClos} / {course.clos.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Outcomes linked to assessments</div>
          </div>
        </div>
      </div>

      {/* Recommended Next Step Callout */}
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Recommended Next Step: {nextAction.label}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">{nextAction.description}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(nextAction.tab)}
          className="px-3.5 py-2 text-xs font-medium text-[#1E3A8A] border border-[#1E3A8A]/30 rounded-lg hover:bg-[#1E3A8A]/5 transition-colors whitespace-nowrap shrink-0"
        >
          Open Workflow
        </button>
      </div>

      {/* 9-Workflow Automated Status Matrix */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Automated Workflow Status Tracker
          </h2>
          <span className="text-xs text-slate-500">
            Click any module to open its interactive workspace
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
          {workflows.map((wf) => {
            const Icon = wf.icon;
            return (
              <button
                key={wf.id}
                type="button"
                onClick={() => onNavigate(wf.id)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-mono text-xs text-slate-400 tabular-nums w-6 shrink-0">
                    {wf.num}.
                  </span>
                  <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {wf.title}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{wf.subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-6 shrink-0">
                  <span className="hidden sm:inline font-mono text-xs tabular-nums text-slate-600">
                    {wf.metric}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium w-32 justify-end ${
                      wf.state === 'done'
                        ? 'text-emerald-700'
                        : wf.state === 'attention'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {wf.state === 'done' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    {wf.state === 'attention' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    {wf.state === 'pending' && <Clock className="w-3.5 h-3.5 shrink-0" />}
                    <span>{wf.statusLabel}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
