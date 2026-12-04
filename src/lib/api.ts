import type {
  ClassActivity,
  ClassAssignment,
  ClassTest,
  Course,
  CourseOutcome,
  CourseQuiz,
  CourseSummary,
  GlobalSearchResult,
  LessonPlan,
  QuestionPaper,
  RagSourceCategory,
  RetrievedChunk,
  SyllabusWeek,
  TestQuestion,
  WorkDiaryEntry,
  WorkflowTab,
} from '../types';

export interface VectorMetadata {
  id: string;
  docId: string;
  docTitle: string;
  chunkIndex: number;
  unitHint: string;
  text: string;
  tokenCount: number;
  dimensions: number;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  listCourses: () => request<{ courses: CourseSummary[] }>('/api/courses'),

  createCourse: (payload: {
    code: string;
    title: string;
    department: string;
    semester: string;
    totalWeeks: number;
    daysPerWeek: number;
    holidays: string;
    accreditationStandard: string;
  }) => request<{ course: Course }>('/api/courses', { method: 'POST', body: JSON.stringify(payload) }),

  getCourse: (courseId: string) =>
    request<{ course: Course; vectors: VectorMetadata[] }>(`/api/courses/${courseId}`),

  deleteCourse: (courseId: string) =>
    request<{ ok: boolean }>(`/api/courses/${courseId}`, { method: 'DELETE' }),

  ingestDocument: (
    courseId: string,
    payload: { title: string; sourceType: 'pdf' | 'text'; text?: string; pdfBase64?: string }
  ) =>
    request<{ course: Course; chunkCount: number; docId: string }>(
      `/api/courses/${courseId}/ingest`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  deleteDocument: (courseId: string, docId: string) =>
    request<{ course: Course }>(`/api/courses/${courseId}/documents/${docId}`, {
      method: 'DELETE',
    }),

  ragSearch: (courseId: string, query: string, topK = 5) =>
    request<{ results: RetrievedChunk[] }>(`/api/courses/${courseId}/rag-search`, {
      method: 'POST',
      body: JSON.stringify({ query, topK }),
    }),

  globalSearch: (payload: {
    query: string;
    courseId?: string;
    category?: 'all' | RagSourceCategory;
    topK?: number;
  }) =>
    request<{ results: GlobalSearchResult[] }>('/api/rag/global-search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  ragChat: (
    courseId: string,
    payload: {
      message: string;
      activeFeature: WorkflowTab;
      documentScope?: string;
      history: Array<{ role: 'user' | 'assistant'; content: string }>;
    }
  ) =>
    request<{ reply: string; retrievedChunks: RetrievedChunk[] }>(
      `/api/courses/${courseId}/rag-chat`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  generateSyllabus: (
    courseId: string,
    payload: {
      totalWeeks: number;
      daysPerWeek: number;
      holidays: string;
      syllabusText?: string;
    }
  ) =>
    request<{ course: Course }>(`/api/courses/${courseId}/syllabus/generate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveSyllabus: (
    courseId: string,
    payload: {
      syllabusDivision: SyllabusWeek[];
      totalWeeks: number;
      daysPerWeek: number;
      holidays: string;
    }
  ) =>
    request<{ course: Course }>(`/api/courses/${courseId}/syllabus`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  generateClassTest: (
    courseId: string,
    payload: {
      topic: string;
      questionCount: number;
      questionTypes: string;
      difficulty: 'Easy' | 'Medium' | 'Hard';
      totalMarks: number;
      durationMinutes: number;
    }
  ) =>
    request<{ course: Course; test: ClassTest }>(
      `/api/courses/${courseId}/class-tests/generate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateClassTest: (courseId: string, testId: string, test: Partial<ClassTest>) =>
    request<{ course: Course }>(`/api/courses/${courseId}/class-tests/${testId}`, {
      method: 'PUT',
      body: JSON.stringify(test),
    }),

  regenerateQuestion: (
    courseId: string,
    question: TestQuestion,
    instruction?: string
  ) =>
    request<{ question: TestQuestion }>(
      `/api/courses/${courseId}/regenerate-question`,
      { method: 'POST', body: JSON.stringify({ question, instruction }) }
    ),

  generateAssignment: (
    courseId: string,
    payload: {
      topic: string;
      assignmentType: 'Individual' | 'Group';
      wordCount: number;
      deadline: string;
      cloCode: string;
      bloomLevel: string;
    }
  ) =>
    request<{ course: Course; assignment: ClassAssignment }>(
      `/api/courses/${courseId}/assignments/generate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateAssignment: (
    courseId: string,
    assignmentId: string,
    payload: Partial<ClassAssignment>
  ) =>
    request<{ course: Course }>(
      `/api/courses/${courseId}/assignments/${assignmentId}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  saveWorkDiary: (courseId: string, workDiary: WorkDiaryEntry[]) =>
    request<{ course: Course }>(`/api/courses/${courseId}/work-diary`, {
      method: 'PUT',
      body: JSON.stringify({ workDiary }),
    }),

  analyzeWorkDiary: (courseId: string, workDiary: WorkDiaryEntry[]) =>
    request<{ course: Course; overallAssessment: string }>(
      `/api/courses/${courseId}/work-diary/analyze`,
      { method: 'POST', body: JSON.stringify({ workDiary }) }
    ),

  generateLessonPlan: (
    courseId: string,
    payload: { weekNumber: number; topic: string; totalMinutes: number }
  ) =>
    request<{ course: Course; lessonPlan: LessonPlan }>(
      `/api/courses/${courseId}/lesson-plans/generate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateLessonPlan: (
    courseId: string,
    planId: string,
    payload: Partial<LessonPlan>
  ) =>
    request<{ course: Course }>(
      `/api/courses/${courseId}/lesson-plans/${planId}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  generateClos: (
    courseId: string,
    payload: { accreditationStandard: string; count: number }
  ) =>
    request<{ course: Course }>(`/api/courses/${courseId}/clos/generate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveClos: (courseId: string, clos: CourseOutcome[]) =>
    request<{ course: Course }>(`/api/courses/${courseId}/clos`, {
      method: 'PUT',
      body: JSON.stringify({ clos }),
    }),

  suggestActivities: (
    courseId: string,
    payload: { topic: string; classSize: number; preferredTypes: string[] }
  ) =>
    request<{ course: Course; activities: ClassActivity[] }>(
      `/api/courses/${courseId}/activities/generate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateActivity: (
    courseId: string,
    activityId: string,
    payload: Partial<ClassActivity>
  ) =>
    request<{ course: Course }>(
      `/api/courses/${courseId}/activities/${activityId}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  generateQuestionPaper: (
    courseId: string,
    payload: {
      examType: 'Midterm' | 'Final' | 'Supplementary';
      durationMinutes: number;
      mcqCount: number;
      mcqMarks: number;
      shortCount: number;
      shortMarks: number;
      longCount: number;
      longMarks: number;
    }
  ) =>
    request<{ course: Course; paper: QuestionPaper }>(
      `/api/courses/${courseId}/question-papers/generate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateQuestionPaper: (
    courseId: string,
    paperId: string,
    payload: Partial<QuestionPaper>
  ) =>
    request<{ course: Course }>(
      `/api/courses/${courseId}/question-papers/${paperId}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  generateQuiz: (
    courseId: string,
    payload: {
      topic: string;
      questionCount: number;
      difficulty: 'Easy' | 'Medium' | 'Hard';
      timerPerQuestionSec: number;
      instantFeedback: boolean;
    }
  ) =>
    request<{ course: Course; quiz: CourseQuiz }>(
      `/api/courses/${courseId}/quizzes/generate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateQuiz: (
    courseId: string,
    quizId: string,
    payload: Partial<CourseQuiz>
  ) =>
    request<{ course: Course }>(`/api/courses/${courseId}/quizzes/${quizId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
