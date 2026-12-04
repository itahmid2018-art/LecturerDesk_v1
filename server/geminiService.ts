import { ThinkingLevel, Type } from '@google/genai';
import type {
  ClassActivity,
  ClassAssignment,
  ClassTest,
  Course,
  CourseOutcome,
  CourseQuiz,
  LessonPlan,
  QuestionPaper,
  RetrievedChunk,
  SyllabusWeek,
  TestQuestion,
  WorkDiaryEntry,
  WorkflowTab,
} from '../src/types.ts';
import { getAiClient } from './geminiClient.ts';
import {
  retrieveContextChunksForChat,
  retrieveDiverseUnitChunks,
  retrieveRelevantChunks,
} from './vectorDb.ts';

const MODEL = 'gemini-4-hydrogen';

function parseJsonResponse<T>(rawText: string | undefined, label: string): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error(`Gemini returned empty output while generating ${label}.`);
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    throw new Error(
      `Failed to parse structured JSON for ${label}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

function formatRagContext(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return 'No indexed syllabus chunks available. Rely on standard university curriculum depth for this course.';
  }
  return chunks
    .map(
      (c, i) =>
        `[Source ${i + 1} | ${c.docTitle} | ${c.unitHint} | Relevance ${c.score}]\n${c.text}`
    )
    .join('\n\n');
}

export async function extractTextFromPdf(base64Data: string): Promise<string> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: base64Data,
          },
        },
        {
          text: 'Extract the complete text of this university syllabus document accurately. Preserve unit titles, module numbers, topic lists, subtopics, credit hours, textbooks, and learning outcomes in clean markdown-style headings and bullet points. Do not summarize or omit details.',
        },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Could not extract readable text from the uploaded PDF.');
  }
  return text;
}

export async function generateSyllabusDivision(params: {
  course: Course;
  totalWeeks: number;
  daysPerWeek: number;
  holidays: string;
  syllabusText: string;
}): Promise<Omit<SyllabusWeek, 'id'>[]> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Analyze this university syllabus for "${params.course.code}: ${params.course.title}" and create an evenly paced ${params.totalWeeks}-week teaching schedule (${params.daysPerWeek} teaching days/week).
Holidays / Non-teaching dates to respect: ${params.holidays || 'Standard weekends only'}.

Strategy:
1. Extract all units, topics, and subtopics.
2. Estimate reading and lecture hours per topic based on complexity.
3. Distribute topics evenly across exactly ${params.totalWeeks} weeks, respecting holidays and natural unit boundaries.

Syllabus Text:
${params.syllabusText.slice(0, 28000)}`,
    config: {
      systemInstruction:
        'You are an experienced university curriculum designer. Output strictly valid JSON matching the schema.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            weekNumber: { type: Type.INTEGER },
            dateRange: { type: Type.STRING, description: 'e.g., Week 1 (Mon-Fri)' },
            unit: { type: Type.STRING },
            topics: { type: Type.ARRAY, items: { type: Type.STRING } },
            subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            readingHours: { type: Type.NUMBER },
            complexity: {
              type: Type.STRING,
              description: 'One of: Introductory, Moderate, High',
            },
            notes: { type: Type.STRING },
          },
          required: [
            'weekNumber',
            'dateRange',
            'unit',
            'topics',
            'subtopics',
            'readingHours',
            'complexity',
            'notes',
          ],
        },
      },
    },
  });

  const parsed = parseJsonResponse<Omit<SyllabusWeek, 'id'>[]>(
    response.text,
    'syllabus division'
  );
  return parsed.map((row, idx) => ({
    weekNumber: row.weekNumber || idx + 1,
    dateRange: row.dateRange || `Week ${idx + 1}`,
    unit: row.unit || 'Unit',
    topics: Array.isArray(row.topics) ? row.topics : [],
    subtopics: Array.isArray(row.subtopics) ? row.subtopics : [],
    readingHours: Number(row.readingHours) || 3,
    complexity:
      row.complexity === 'Introductory' || row.complexity === 'High'
        ? row.complexity
        : 'Moderate',
    notes: row.notes || '',
  }));
}

export async function generateClassTest(params: {
  course: Course;
  topic: string;
  questionCount: number;
  questionTypes: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  totalMarks: number;
  durationMinutes: number;
}): Promise<{
  title: string;
  questions: Omit<TestQuestion, 'id'>[];
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveRelevantChunks(
    params.course.id,
    `${params.course.title} ${params.topic} concepts definitions applications`,
    6
  );
  const cloContext = params.course.clos.length
    ? params.course.clos.map((c) => `${c.code}: ${c.statement}`).join('\n')
    : 'CLO-1 (Default course comprehension)';

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Generate a university class test for "${params.course.code}: ${params.course.title}".
Topic Focus: ${params.topic}
Number of Questions: ${params.questionCount}
Question Format Preference: ${params.questionTypes} (use exact types: MCQ, Short, or Long)
Difficulty: ${params.difficulty}
Target Total Marks: ${params.totalMarks} (ensure individual question marks sum to ${params.totalMarks})

Course Learning Outcomes available for tagging:
${cloContext}

Retrieved Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}

For MCQs, provide exactly 4 options in the options array. For Short or Long questions, return an empty options array []. Provide complete correct answers and clear grading explanations.`,
    config: {
      systemInstruction:
        'You are a university professor writing rigorous, unambiguous assessment items grounded in the retrieved syllabus chunks.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                number: { type: Type.INTEGER },
                type: { type: Type.STRING, description: 'MCQ, Short, or Long' },
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.STRING },
                explanation: { type: Type.STRING },
                marks: { type: Type.NUMBER },
                difficulty: { type: Type.STRING, description: 'Easy, Medium, or Hard' },
                topic: { type: Type.STRING },
                cloCode: { type: Type.STRING },
              },
              required: [
                'number',
                'type',
                'question',
                'options',
                'correctAnswer',
                'explanation',
                'marks',
                'difficulty',
                'topic',
                'cloCode',
              ],
            },
          },
        },
        required: ['title', 'questions'],
      },
    },
  });

  const parsed = parseJsonResponse<{
    title: string;
    questions: Omit<TestQuestion, 'id'>[];
  }>(response.text, 'class test');

  return {
    title: parsed.title || `${params.topic} — Class Test`,
    questions: parsed.questions.map((q, i) => ({
      number: q.number || i + 1,
      type: q.type === 'MCQ' || q.type === 'Long' ? q.type : 'Short',
      question: q.question,
      options: Array.isArray(q.options) ? q.options : [],
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      marks: Number(q.marks) || 1,
      difficulty:
        q.difficulty === 'Easy' || q.difficulty === 'Hard'
          ? q.difficulty
          : params.difficulty,
      topic: q.topic || params.topic,
      cloCode: q.cloCode || 'CLO-1',
    })),
    retrievedChunks,
  };
}

export async function regenerateSingleQuestion(params: {
  course: Course;
  existingQuestion: TestQuestion;
  instruction?: string;
}): Promise<Omit<TestQuestion, 'id'>> {
  const retrievedChunks = await retrieveRelevantChunks(
    params.course.id,
    `${params.existingQuestion.topic} ${params.existingQuestion.question}`,
    4
  );

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Replace this single ${params.existingQuestion.type} question with a fresh, distinct alternative covering the same syllabus area (${params.existingQuestion.topic}), keeping marks = ${params.existingQuestion.marks} and difficulty = ${params.existingQuestion.difficulty}.
${params.instruction ? `Faculty guidance: ${params.instruction}` : ''}

Previous question to replace:
${params.existingQuestion.question}

Retrieved Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          number: { type: Type.INTEGER },
          type: { type: Type.STRING },
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctAnswer: { type: Type.STRING },
          explanation: { type: Type.STRING },
          marks: { type: Type.NUMBER },
          difficulty: { type: Type.STRING },
          topic: { type: Type.STRING },
          cloCode: { type: Type.STRING },
        },
        required: [
          'number',
          'type',
          'question',
          'options',
          'correctAnswer',
          'explanation',
          'marks',
          'difficulty',
          'topic',
          'cloCode',
        ],
      },
    },
  });

  const q = parseJsonResponse<Omit<TestQuestion, 'id'>>(
    response.text,
    'question regeneration'
  );
  return {
    ...q,
    number: params.existingQuestion.number,
    type: params.existingQuestion.type,
    marks: params.existingQuestion.marks,
    options: params.existingQuestion.type === 'MCQ' ? q.options : [],
    cloCode: q.cloCode || params.existingQuestion.cloCode,
  };
}

export async function generateAssignment(params: {
  course: Course;
  topic: string;
  assignmentType: 'Individual' | 'Group';
  wordCount: number;
  deadline: string;
  cloCode: string;
  bloomLevel: string;
}): Promise<{
  assignment: Omit<ClassAssignment, 'id' | 'courseId' | 'createdAt' | 'published' | 'retrievedChunks'>;
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveRelevantChunks(
    params.course.id,
    `${params.topic} ${params.bloomLevel} assignment project`,
    5
  );
  const cloObj = params.course.clos.find((c) => c.code === params.cloCode);

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Create a university ${params.assignmentType} assignment for "${params.course.code}: ${params.course.title}".
Topic: ${params.topic}
Target Word Count / Scope: ~${params.wordCount} words
Deadline: ${params.deadline}
Target Learning Outcome: ${params.cloCode}${cloObj ? ` (${cloObj.statement})` : ''}
Target Bloom's Taxonomy Level: ${params.bloomLevel}

Retrieved Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}

Include a clear academic brief, numbered instructions, concrete deliverables, and a 4-row grading rubric summing to 100% weight.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          brief: { type: Type.STRING },
          instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
          deliverables: { type: Type.ARRAY, items: { type: Type.STRING } },
          rubric: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                criterion: { type: Type.STRING },
                weightPercent: { type: Type.NUMBER },
                exemplary: { type: Type.STRING },
                proficient: { type: Type.STRING },
                developing: { type: Type.STRING },
              },
              required: [
                'criterion',
                'weightPercent',
                'exemplary',
                'proficient',
                'developing',
              ],
            },
          },
        },
        required: ['title', 'brief', 'instructions', 'deliverables', 'rubric'],
      },
    },
  });

  const parsed = parseJsonResponse<{
    title: string;
    brief: string;
    instructions: string[];
    deliverables: string[];
    rubric: Array<{
      criterion: string;
      weightPercent: number;
      exemplary: string;
      proficient: string;
      developing: string;
    }>;
  }>(response.text, 'class assignment');

  return {
    assignment: {
      title: parsed.title,
      topic: params.topic,
      assignmentType: params.assignmentType,
      wordCount: params.wordCount,
      deadline: params.deadline,
      cloCode: params.cloCode,
      bloomLevel: params.bloomLevel,
      brief: parsed.brief,
      instructions: parsed.instructions,
      deliverables: parsed.deliverables,
      rubric: parsed.rubric.map((r, i) => ({ ...r, id: `rubric-${i + 1}` })),
    },
    retrievedChunks,
  };
}

export async function analyzeWorkDiaryDeviations(params: {
  course: Course;
  entries: WorkDiaryEntry[];
}): Promise<{
  overallAssessment: string;
  updates: Array<{ weekNumber: number; deviationNotes: string; aiMakeupPlan: string }>;
}> {
  const ai = getAiClient();
  const focusEntries = params.entries.filter(
    (e) => e.status === 'Partial' || e.status === 'Not Done'
  );
  if (focusEntries.length === 0) {
    return {
      overallAssessment:
        'All recorded teaching weeks are on schedule with zero curriculum gaps.',
      updates: [],
    };
  }

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Compare planned syllabus vs actual classes conducted for "${params.course.code}: ${params.course.title}" and create concrete remedial makeup plans for every Partial or Not Done week.

Weeks with deviations:
${JSON.stringify(
  focusEntries.map((e) => ({
    weekNumber: e.weekNumber,
    unit: e.unit,
    plannedTopics: e.plannedTopics,
    actualCovered: e.actualCovered,
    status: e.status,
    classesPlanned: e.classesPlanned,
    classesConducted: e.classesConducted,
  })),
  null,
  2
)}

Upcoming weeks available to absorb makeup work:
${JSON.stringify(
  params.entries
    .filter((e) => e.status === 'Upcoming')
    .slice(0, 4)
    .map((e) => ({ weekNumber: e.weekNumber, plannedTopics: e.plannedTopics })),
  null,
  2
)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallAssessment: { type: Type.STRING },
          updates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                weekNumber: { type: Type.INTEGER },
                deviationNotes: { type: Type.STRING },
                aiMakeupPlan: { type: Type.STRING },
              },
              required: ['weekNumber', 'deviationNotes', 'aiMakeupPlan'],
            },
          },
        },
        required: ['overallAssessment', 'updates'],
      },
    },
  });

  return parseJsonResponse(response.text, 'work diary deviation analysis');
}

export async function generateLessonPlan(params: {
  course: Course;
  weekNumber: number;
  topic: string;
  totalMinutes: number;
}): Promise<{
  lessonPlan: Omit<LessonPlan, 'id' | 'courseId' | 'createdAt' | 'retrievedChunks'>;
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveRelevantChunks(
    params.course.id,
    `${params.topic} Week ${params.weekNumber} lecture examples`,
    5
  );

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Create a detailed ${params.totalMinutes}-minute university lesson plan for Week ${params.weekNumber} of "${params.course.code}: ${params.course.title}".
Topic: ${params.topic}

Retrieved Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}

Required structure:
- 3 measurable learning objectives using Bloom's Taxonomy verbs
- Timed sections (Intro Activity, Core Concept Delivery, Guided Practice / Worked Examples, Summary & Assessment Check) whose durationMinutes sum to exactly ${params.totalMinutes}
- Concrete worked examples
- Summary, quick formative assessment check, homework task, and recommended reading/resources`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                durationMinutes: { type: Type.NUMBER },
                activityType: { type: Type.STRING },
                content: { type: Type.STRING },
                instructorNotes: { type: Type.STRING },
              },
              required: [
                'title',
                'durationMinutes',
                'activityType',
                'content',
                'instructorNotes',
              ],
            },
          },
          examples: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
          assessmentCheck: { type: Type.STRING },
          homework: { type: Type.STRING },
          resources: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'objectives',
          'sections',
          'examples',
          'summary',
          'assessmentCheck',
          'homework',
          'resources',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<{
    objectives: string[];
    sections: Array<{
      title: string;
      durationMinutes: number;
      activityType: string;
      content: string;
      instructorNotes: string;
    }>;
    examples: string[];
    summary: string;
    assessmentCheck: string;
    homework: string;
    resources: string[];
  }>(response.text, 'lesson plan');

  return {
    lessonPlan: {
      weekNumber: params.weekNumber,
      topic: params.topic,
      totalMinutes: params.totalMinutes,
      objectives: parsed.objectives,
      sections: parsed.sections.map((s, idx) => ({
        ...s,
        id: `sec-${idx + 1}`,
      })),
      examples: parsed.examples,
      summary: parsed.summary,
      assessmentCheck: parsed.assessmentCheck,
      homework: parsed.homework,
      resources: parsed.resources,
    },
    retrievedChunks,
  };
}

export async function generateCourseOutcomes(params: {
  course: Course;
  accreditationStandard: string;
  count: number;
}): Promise<{
  clos: Omit<CourseOutcome, 'id' | 'mappedAssessments'>[];
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveDiverseUnitChunks(params.course.id, 2, 12);
  const fullDocText = params.course.documents
    .map((d) => d.rawText)
    .join('\n\n')
    .slice(0, 18000);

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Generate ${params.count} measurable Course Learning Outcomes (CLOs) for "${params.course.code}: ${params.course.title}".
Accreditation Standard: ${params.accreditationStandard}
Use strong, observable action verbs across Bloom's Taxonomy (Remember, Understand, Apply, Analyze, Evaluate, Create). Ensure full coverage of all course units.

Syllabus Context:
${fullDocText || formatRagContext(retrievedChunks)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING, description: 'e.g., CLO-1' },
            statement: { type: Type.STRING },
            bloomVerb: { type: Type.STRING },
            bloomLevel: {
              type: Type.STRING,
              description:
                'One of: Remember, Understand, Apply, Analyze, Evaluate, Create',
            },
          },
          required: ['code', 'statement', 'bloomVerb', 'bloomLevel'],
        },
      },
    },
  });

  const parsed = parseJsonResponse<
    Array<{
      code: string;
      statement: string;
      bloomVerb: string;
      bloomLevel: CourseOutcome['bloomLevel'];
    }>
  >(response.text, 'Course Learning Outcomes');

  return {
    clos: parsed.map((c, idx) => ({
      code: c.code || `CLO-${idx + 1}`,
      statement: c.statement,
      bloomVerb: c.bloomVerb,
      bloomLevel: c.bloomLevel,
      accreditationStandard: params.accreditationStandard,
    })),
    retrievedChunks,
  };
}

export async function suggestClassActivities(params: {
  course: Course;
  topic: string;
  classSize: number;
  preferredTypes: string[];
}): Promise<{
  activities: Array<
    Omit<ClassActivity, 'id' | 'courseId' | 'createdAt' | 'selected' | 'retrievedChunks'>
  >;
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveRelevantChunks(
    params.course.id,
    `${params.topic} practical applications case study discussion`,
    5
  );

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Suggest 3 distinct, practical interactive classroom activities for "${params.course.code}: ${params.course.title}".
Topic: ${params.topic}
Class Size: ${params.classSize} students
Preferred Formats: ${params.preferredTypes.join(', ') || 'Group Discussion, Case Study, Debate, Mini-Project, Live Quiz'}

Retrieved Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}

Each activity must include step-by-step instructions, realistic time allocation for ${params.classSize} students, required materials, expected learning outcomes, and facilitation tips.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            activityType: {
              type: Type.STRING,
              description:
                'One of: Group Discussion, Case Study, Live Quiz, Mini-Project, Debate',
            },
            title: { type: Type.STRING },
            durationMinutes: { type: Type.NUMBER },
            instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
            materials: { type: Type.ARRAY, items: { type: Type.STRING } },
            expectedOutcomes: { type: Type.ARRAY, items: { type: Type.STRING } },
            facilitationTips: { type: Type.STRING },
          },
          required: [
            'activityType',
            'title',
            'durationMinutes',
            'instructions',
            'materials',
            'expectedOutcomes',
            'facilitationTips',
          ],
        },
      },
    },
  });

  const parsed = parseJsonResponse<
    Array<{
      activityType: ClassActivity['activityType'];
      title: string;
      durationMinutes: number;
      instructions: string[];
      materials: string[];
      expectedOutcomes: string[];
      facilitationTips: string;
    }>
  >(response.text, 'class activities');

  return {
    activities: parsed.map((a) => ({
      topic: params.topic,
      classSize: params.classSize,
      activityType: a.activityType,
      title: a.title,
      durationMinutes: Number(a.durationMinutes) || 20,
      instructions: a.instructions,
      materials: a.materials,
      expectedOutcomes: a.expectedOutcomes,
      facilitationTips: a.facilitationTips,
    })),
    retrievedChunks,
  };
}

export async function generateQuestionPaper(params: {
  course: Course;
  examType: 'Midterm' | 'Final' | 'Supplementary';
  durationMinutes: number;
  mcqCount: number;
  mcqMarks: number;
  shortCount: number;
  shortMarks: number;
  longCount: number;
  longMarks: number;
}): Promise<{
  paper: Omit<QuestionPaper, 'id' | 'courseId' | 'createdAt' | 'retrievedChunks'>;
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveDiverseUnitChunks(params.course.id, 2, 12);
  const totalMarks =
    params.mcqCount * params.mcqMarks +
    params.shortCount * params.shortMarks +
    params.longCount * params.longMarks;
  const cloContext = params.course.clos.length
    ? params.course.clos.map((c) => `${c.code}: ${c.statement}`).join('\n')
    : 'CLO-1, CLO-2, CLO-3';

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Generate a balanced, formal university ${params.examType} Question Paper for "${params.course.code}: ${params.course.title}".
Total Marks: ${totalMarks}
Duration: ${params.durationMinutes} minutes

Required Sections:
- Section A: ${params.mcqCount} MCQs (${params.mcqMarks} mark(s) each, 4 options per question)
- Section B: ${params.shortCount} Short Answer questions (${params.shortMarks} marks each, options: [])
- Section C: ${params.longCount} Long / Analytical questions (${params.longMarks} marks each, options: [])

Cover all syllabus units proportionally. Map each question to a CLO code and syllabus topic.
CLOs:
${cloContext}

Retrieved Multi-Unit Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                instructions: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      number: { type: Type.INTEGER },
                      type: { type: Type.STRING },
                      question: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctAnswer: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      marks: { type: Type.NUMBER },
                      difficulty: { type: Type.STRING },
                      topic: { type: Type.STRING },
                      cloCode: { type: Type.STRING },
                    },
                    required: [
                      'number',
                      'type',
                      'question',
                      'options',
                      'correctAnswer',
                      'explanation',
                      'marks',
                      'difficulty',
                      'topic',
                      'cloCode',
                    ],
                  },
                },
              },
              required: ['name', 'instructions', 'questions'],
            },
          },
        },
        required: ['title', 'sections'],
      },
    },
  });

  const parsed = parseJsonResponse<{
    title: string;
    sections: Array<{
      name: string;
      instructions: string;
      questions: Omit<TestQuestion, 'id'>[];
    }>;
  }>(response.text, 'question paper');

  return {
    paper: {
      title:
        parsed.title ||
        `${params.course.code} ${params.examType} Examination`,
      examType: params.examType,
      totalMarks,
      durationMinutes: params.durationMinutes,
      sections: parsed.sections.map((sec, sIdx) => ({
        name: sec.name,
        instructions: sec.instructions,
        questions: sec.questions.map((q, qIdx) => ({
          ...q,
          id: `qp-${sIdx}-${qIdx}-${Date.now()}`,
          options: Array.isArray(q.options) ? q.options : [],
        })),
      })),
    },
    retrievedChunks,
  };
}

export async function generateQuiz(params: {
  course: Course;
  topic: string;
  questionCount: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  timerPerQuestionSec: number;
  instantFeedback: boolean;
}): Promise<{
  quiz: Omit<CourseQuiz, 'id' | 'courseId' | 'createdAt' | 'published' | 'retrievedChunks'>;
  retrievedChunks: RetrievedChunk[];
}> {
  const retrievedChunks = await retrieveRelevantChunks(
    params.course.id,
    `${params.topic} quiz concepts key facts`,
    5
  );

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Generate a ${params.questionCount}-question multiple-choice quiz on "${params.topic}" for "${params.course.code}: ${params.course.title}".
Difficulty: ${params.difficulty}
Each question must have exactly 4 distinct options, a 0-based correctIndex (0-3), and a concise 1-sentence explanation.

Retrieved Syllabus Context (RAG):
${formatRagContext(retrievedChunks)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
        required: ['title', 'questions'],
      },
    },
  });

  const parsed = parseJsonResponse<{
    title: string;
    questions: Array<{
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }>;
  }>(response.text, 'quiz');

  return {
    quiz: {
      title: parsed.title || `${params.topic} Quiz`,
      topic: params.topic,
      difficulty: params.difficulty,
      timerPerQuestionSec: params.timerPerQuestionSec,
      instantFeedback: params.instantFeedback,
      questions: parsed.questions.map((q, i) => ({
        id: `quiz-q-${i + 1}-${Date.now()}`,
        question: q.question,
        options: q.options.slice(0, 4),
        correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
        explanation: q.explanation,
      })),
    },
    retrievedChunks,
  };
}

function buildFeatureContextSnapshot(
  course: Course,
  activeFeature: WorkflowTab
): { featureName: string; snapshot: string } {
  switch (activeFeature) {
    case 'syllabus':
      return {
        featureName: '1. Syllabus Division',
        snapshot:
          course.syllabusDivision.length > 0
            ? `Total weeks: ${course.totalWeeks}, Days/week: ${course.daysPerWeek}, Holidays: ${course.holidays || 'None'}\nWeekly schedule:\n` +
              course.syllabusDivision
                .map(
                  (w) =>
                    `- Week ${w.weekNumber} (${w.unit}): ${w.topics.join(', ')} [${w.readingHours}h, ${w.complexity}]`
                )
                .join('\n')
            : 'No weekly syllabus division has been generated yet.',
      };
    case 'class-test':
      return {
        featureName: '2. Class Test Generator',
        snapshot:
          course.classTests.length > 0
            ? course.classTests
                .slice(0, 3)
                .map(
                  (t) =>
                    `- ${t.title} (Topic: ${t.topic}, ${t.difficulty}, ${t.totalMarks} marks, ${t.questions.length} questions)`
                )
                .join('\n')
            : 'No class tests generated yet.',
      };
    case 'assignments':
      return {
        featureName: '3. Class Assignments',
        snapshot:
          course.assignments.length > 0
            ? course.assignments
                .slice(0, 3)
                .map(
                  (a) =>
                    `- ${a.title} (${a.assignmentType}, ${a.cloCode}, Bloom: ${a.bloomLevel}, Due: ${a.deadline}, Published: ${a.published})`
                )
                .join('\n')
            : 'No class assignments drafted yet.',
      };
    case 'work-diary':
      return {
        featureName: '4. Work Diary Preparation',
        snapshot:
          course.workDiary.length > 0
            ? course.workDiary
                .map(
                  (e) =>
                    `- Week ${e.weekNumber} (${e.unit}): Status=${e.status}, Classes=${e.classesConducted}/${e.classesPlanned}, Planned=[${e.plannedTopics.join(', ')}], Covered="${e.actualCovered || 'N/A'}"${e.deviationNotes ? `, Gap="${e.deviationNotes}"` : ''}`
                )
                .join('\n')
            : 'Work diary is empty because Syllabus Division has not been saved yet.',
      };
    case 'lesson-plan':
      return {
        featureName: '5. Lesson Plan Preparation',
        snapshot:
          course.lessonPlans.length > 0
            ? course.lessonPlans
                .slice(0, 4)
                .map(
                  (lp) =>
                    `- Week ${lp.weekNumber}: ${lp.topic} (${lp.totalMinutes} mins, ${lp.sections.length} segments, Objectives: ${lp.objectives.join('; ')})`
                )
                .join('\n')
            : 'No lesson plans created yet.',
      };
    case 'clos':
      return {
        featureName: '6. Course Learning Outcomes (CLOs)',
        snapshot:
          course.clos.length > 0
            ? `Standard: ${course.accreditationStandard}\n` +
              course.clos
                .map(
                  (c) =>
                    `- ${c.code} [${c.bloomLevel} / ${c.bloomVerb}]: ${c.statement} (Mapped assessments: ${c.mappedAssessments.length})`
                )
                .join('\n')
            : `No CLOs generated yet (Accreditation: ${course.accreditationStandard}).`,
      };
    case 'activities':
      return {
        featureName: '7. Class Activities',
        snapshot:
          course.activities.length > 0
            ? course.activities
                .slice(0, 4)
                .map(
                  (a) =>
                    `- ${a.title} (${a.activityType}, Topic: ${a.topic}, ${a.classSize} students, ${a.durationMinutes} mins, Selected: ${a.selected})`
                )
                .join('\n')
            : 'No classroom activities suggested yet.',
      };
    case 'question-paper':
      return {
        featureName: '8. Question Paper Generator',
        snapshot:
          course.questionPapers.length > 0
            ? course.questionPapers
                .slice(0, 3)
                .map(
                  (p) =>
                    `- ${p.title} (${p.examType}, ${p.totalMarks} marks, ${p.durationMinutes} mins, Sections: ${p.sections.map((s) => `${s.name}:${s.questions.length}q`).join(', ')})`
                )
                .join('\n')
            : 'No formal question papers generated yet.',
      };
    case 'quiz':
      return {
        featureName: '9. Interactive Quiz',
        snapshot:
          course.quizzes.length > 0
            ? course.quizzes
                .slice(0, 4)
                .map(
                  (q) =>
                    `- ${q.title} (Topic: ${q.topic}, ${q.difficulty}, ${q.questions.length} MCQs, Timer: ${q.timerPerQuestionSec}s, Published: ${q.published})`
                )
                .join('\n')
            : 'No quizzes generated yet.',
      };
    case 'rag':
      return {
        featureName: 'RAG Vector Library',
        snapshot:
          course.documents.length > 0
            ? course.documents
                .map(
                  (d) =>
                    `- ${d.title} (${d.sourceType.toUpperCase()}, ${d.chunkCount} chunks)`
                )
                .join('\n')
            : 'No documents ingested into the vector database yet.',
      };
    default:
      return {
        featureName: 'Overview & Tracker',
        snapshot: `Documents: ${course.documents.length}, Syllabus Weeks: ${course.syllabusDivision.length}/${course.totalWeeks}, CLOs: ${course.clos.length}, Tests: ${course.classTests.length}, Assignments: ${course.assignments.length}, Lesson Plans: ${course.lessonPlans.length}, Question Papers: ${course.questionPapers.length}, Quizzes: ${course.quizzes.length}.`,
      };
  }
}

export async function answerContextualRagChat(params: {
  course: Course;
  activeFeature: WorkflowTab;
  documentScope?: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ reply: string; retrievedChunks: RetrievedChunk[] }> {
  const retrievedChunks = await retrieveContextChunksForChat({
    course: params.course,
    query: params.message,
    documentScope: params.documentScope,
    topK: 6,
  });

  const { featureName, snapshot } = buildFeatureContextSnapshot(
    params.course,
    params.activeFeature
  );

  const systemInstruction = `You are an academic AI assistant embedded inside FacultyDesk for university lecturers.
Course: ${params.course.code} — ${params.course.title} (${params.course.department}, ${params.course.semester}, ${params.course.accreditationStandard})
Active Feature Currently Open: ${featureName}
Document Scope Filter: ${params.documentScope || 'all'}

Current State of Active Feature:
${snapshot}

Retrieved RAG Document Chunks:
${formatRagContext(retrievedChunks)}

Instructions:
1. Ground your answer directly in the Retrieved RAG Document Chunks and Current State of Active Feature above.
2. Tailor your response format to help the lecturer specifically with the active feature (${featureName})—for example, offering actionable exam questions, rubric criteria, makeup schedules, Bloom-aligned CLO wording, or lecture examples depending on where they are working.
3. Reference source document titles or units naturally when citing syllabus details. If the indexed documents lack specific information asked for, state that clearly rather than fabricating facts.
4. Keep responses concise, structured, and immediately usable by a university lecturer.`;

  const conversationContents = [
    ...params.history.slice(-8).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    {
      role: 'user',
      parts: [{ text: params.message }],
    },
  ];

  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: conversationContents,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('Gemini returned an empty chat response.');
  }

  return { reply, retrievedChunks };
}
