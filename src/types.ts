export type WorkflowTab =
  | 'overview'
  | 'rag'
  | 'syllabus'
  | 'class-test'
  | 'assignments'
  | 'work-diary'
  | 'lesson-plan'
  | 'clos'
  | 'activities'
  | 'question-paper'
  | 'quiz';

export type RagSourceCategory = 'syllabus' | 'lesson-plan' | 'question-paper';

export interface CourseDocument {
  id: string;
  courseId: string;
  title: string;
  sourceType: 'pdf' | 'text';
  charCount: number;
  chunkCount: number;
  rawText: string;
  createdAt: string;
}

export interface VectorChunk {
  id: string;
  courseId: string;
  docId: string;
  docTitle: string;
  chunkIndex: number;
  unitHint: string;
  text: string;
  tokenCount: number;
  embedding: number[];
  sourceCategory?: RagSourceCategory;
  targetTab?: WorkflowTab;
  itemId?: string;
}

export interface RetrievedChunk {
  id: string;
  docTitle: string;
  unitHint: string;
  chunkIndex: number;
  text: string;
  score: number;
}

export interface GlobalSearchResult {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  docTitle: string;
  unitHint: string;
  chunkIndex: number;
  text: string;
  score: number;
  sourceCategory: RagSourceCategory;
  targetTab: WorkflowTab;
  itemId?: string;
}

export interface RagChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  featureAtTime: WorkflowTab;
  retrievedChunks?: RetrievedChunk[];
  createdAt: string;
}

export interface SyllabusWeek {
  id: string;
  weekNumber: number;
  dateRange: string;
  unit: string;
  topics: string[];
  subtopics: string[];
  readingHours: number;
  complexity: 'Introductory' | 'Moderate' | 'High';
  notes: string;
}

export interface TestQuestion {
  id: string;
  number: number;
  type: 'MCQ' | 'Short' | 'Long';
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  marks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  cloCode: string;
}

export interface ClassTest {
  id: string;
  courseId: string;
  title: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  totalMarks: number;
  durationMinutes: number;
  questions: TestQuestion[];
  retrievedChunks: RetrievedChunk[];
  createdAt: string;
}

export interface RubricRow {
  id: string;
  criterion: string;
  weightPercent: number;
  exemplary: string;
  proficient: string;
  developing: string;
}

export interface ClassAssignment {
  id: string;
  courseId: string;
  title: string;
  topic: string;
  assignmentType: 'Individual' | 'Group';
  wordCount: number;
  deadline: string;
  cloCode: string;
  bloomLevel: string;
  brief: string;
  instructions: string[];
  deliverables: string[];
  rubric: RubricRow[];
  published: boolean;
  retrievedChunks: RetrievedChunk[];
  createdAt: string;
}

export type DiaryStatus = 'Completed' | 'Partial' | 'Not Done' | 'Upcoming';

export interface WorkDiaryEntry {
  id: string;
  weekNumber: number;
  dateRange: string;
  unit: string;
  plannedTopics: string[];
  actualCovered: string;
  status: DiaryStatus;
  classesPlanned: number;
  classesConducted: number;
  deviationNotes: string;
  aiMakeupPlan: string;
  updatedAt: string;
}

export interface LessonSection {
  id: string;
  title: string;
  durationMinutes: number;
  activityType: string;
  content: string;
  instructorNotes: string;
}

export interface LessonPlan {
  id: string;
  courseId: string;
  weekNumber: number;
  topic: string;
  totalMinutes: number;
  objectives: string[];
  sections: LessonSection[];
  examples: string[];
  summary: string;
  assessmentCheck: string;
  homework: string;
  resources: string[];
  retrievedChunks: RetrievedChunk[];
  createdAt: string;
}

export interface CourseOutcome {
  id: string;
  code: string;
  statement: string;
  bloomVerb: string;
  bloomLevel: 'Remember' | 'Understand' | 'Apply' | 'Analyze' | 'Evaluate' | 'Create';
  accreditationStandard: string;
  mappedAssessments: string[];
}

export interface ClassActivity {
  id: string;
  courseId: string;
  topic: string;
  classSize: number;
  activityType: 'Group Discussion' | 'Case Study' | 'Live Quiz' | 'Mini-Project' | 'Debate';
  title: string;
  durationMinutes: number;
  instructions: string[];
  materials: string[];
  expectedOutcomes: string[];
  facilitationTips: string;
  selected: boolean;
  retrievedChunks: RetrievedChunk[];
  createdAt: string;
}

export interface QuestionPaperSection {
  name: string;
  instructions: string;
  questions: TestQuestion[];
}

export interface QuestionPaper {
  id: string;
  courseId: string;
  title: string;
  examType: 'Midterm' | 'Final' | 'Supplementary';
  totalMarks: number;
  durationMinutes: number;
  sections: QuestionPaperSection[];
  retrievedChunks: RetrievedChunk[];
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseQuiz {
  id: string;
  courseId: string;
  title: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  timerPerQuestionSec: number;
  instantFeedback: boolean;
  questions: QuizQuestion[];
  published: boolean;
  retrievedChunks: RetrievedChunk[];
  createdAt: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  department: string;
  semester: string;
  totalWeeks: number;
  daysPerWeek: number;
  holidays: string;
  accreditationStandard: string;
  documents: CourseDocument[];
  syllabusDivision: SyllabusWeek[];
  classTests: ClassTest[];
  assignments: ClassAssignment[];
  workDiary: WorkDiaryEntry[];
  lessonPlans: LessonPlan[];
  clos: CourseOutcome[];
  activities: ClassActivity[];
  questionPapers: QuestionPaper[];
  quizzes: CourseQuiz[];
  createdAt: string;
  updatedAt: string;
}

export interface CourseSummary {
  id: string;
  code: string;
  title: string;
  department: string;
  semester: string;
  totalWeeks: number;
  chunkCount: number;
  syllabusWeeksCount: number;
  cloCount: number;
  classTestCount: number;
  assignmentCount: number;
  lessonPlanCount: number;
  diaryCompletedCount: number;
  diaryDeviationCount: number;
  activityCount: number;
  questionPaperCount: number;
  quizCount: number;
}
