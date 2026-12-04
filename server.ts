import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  ClassActivity,
  ClassAssignment,
  ClassTest,
  Course,
  CourseOutcome,
  CourseQuiz,
  CourseSummary,
  LessonPlan,
  QuestionPaper,
  SyllabusWeek,
  WorkDiaryEntry,
} from './src/types.ts';
import { formatGeminiError } from './server/geminiClient.ts';
import {
  analyzeWorkDiaryDeviations,
  answerContextualRagChat,
  extractTextFromPdf,
  generateAssignment,
  generateClassTest,
  generateCourseOutcomes,
  generateLessonPlan,
  generateQuestionPaper,
  generateQuiz,
  generateSyllabusDivision,
  regenerateSingleQuestion,
  suggestClassActivities,
} from './server/geminiService.ts';
import {
  createCourseRecord,
  deleteCourseRecord,
  deleteDocumentVectors,
  getCourseById,
  getCourseVectors,
  readDb,
  updateCourse,
} from './server/store.ts';
import {
  globalRagSearch,
  indexCourseDocument,
  indexLessonPlan,
  indexQuestionPaper,
  indexSyllabusDivision,
  retrieveRelevantChunks,
} from './server/vectorDb.ts';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

function summarizeCourse(course: Course, chunkCount: number): CourseSummary {
  return {
    id: course.id,
    code: course.code,
    title: course.title,
    department: course.department,
    semester: course.semester,
    totalWeeks: course.totalWeeks,
    chunkCount,
    syllabusWeeksCount: course.syllabusDivision.length,
    cloCount: course.clos.length,
    classTestCount: course.classTests.length,
    assignmentCount: course.assignments.length,
    lessonPlanCount: course.lessonPlans.length,
    diaryCompletedCount: course.workDiary.filter((w) => w.status === 'Completed').length,
    diaryDeviationCount: course.workDiary.filter(
      (w) => w.status === 'Partial' || w.status === 'Not Done'
    ).length,
    activityCount: course.activities.length,
    questionPaperCount: course.questionPapers.length,
    quizCount: course.quizzes.length,
  };
}

function syncCloAssessmentMappings(course: Course): Course {
  if (course.clos.length === 0) return course;
  const mappings = new Map<string, Set<string>>();
  for (const clo of course.clos) {
    mappings.set(clo.code, new Set<string>());
  }

  for (const test of course.classTests) {
    for (const q of test.questions) {
      if (mappings.has(q.cloCode)) {
        mappings.get(q.cloCode)!.add(`Test: ${test.title}`);
      }
    }
  }
  for (const assignment of course.assignments) {
    if (mappings.has(assignment.cloCode)) {
      mappings.get(assignment.cloCode)!.add(`Assignment: ${assignment.title}`);
    }
  }
  for (const paper of course.questionPapers) {
    for (const sec of paper.sections) {
      for (const q of sec.questions) {
        if (mappings.has(q.cloCode)) {
          mappings.get(q.cloCode)!.add(`Exam: ${paper.title}`);
        }
      }
    }
  }

  return {
    ...course,
    clos: course.clos.map((clo) => ({
      ...clo,
      mappedAssessments: Array.from(mappings.get(clo.code) ?? []),
    })),
  };
}

function buildDiaryFromSyllabus(
  syllabus: SyllabusWeek[],
  existingDiary: WorkDiaryEntry[],
  daysPerWeek: number
): WorkDiaryEntry[] {
  const existingByWeek = new Map(existingDiary.map((e) => [e.weekNumber, e]));
  return syllabus.map((week) => {
    const prev = existingByWeek.get(week.weekNumber);
    return {
      id: prev?.id ?? crypto.randomUUID(),
      weekNumber: week.weekNumber,
      dateRange: week.dateRange,
      unit: week.unit,
      plannedTopics: week.topics,
      actualCovered: prev?.actualCovered ?? '',
      status: prev?.status ?? 'Upcoming',
      classesPlanned: prev?.classesPlanned ?? daysPerWeek,
      classesConducted: prev?.classesConducted ?? 0,
      deviationNotes: prev?.deviationNotes ?? '',
      aiMakeupPlan: prev?.aiMakeupPlan ?? '',
      updatedAt: prev?.updatedAt ?? new Date().toISOString(),
    };
  });
}

// List courses & summaries
app.get('/api/courses', (_req, res) => {
  const db = readDb();
  const summaries = db.courses.map((course) => {
    const chunks = db.vectors.filter((v) => v.courseId === course.id).length;
    return summarizeCourse(course, chunks);
  });
  res.json({ courses: summaries });
});

// Create course
app.post('/api/courses', (req, res) => {
  const { code, title, department, semester, totalWeeks, daysPerWeek, holidays, accreditationStandard } =
    req.body ?? {};
  if (!code?.trim() || !title?.trim()) {
    res.status(400).json({ error: 'Course code and title are required.' });
    return;
  }
  const now = new Date().toISOString();
  const course: Course = {
    id: crypto.randomUUID(),
    code: String(code).trim(),
    title: String(title).trim(),
    department: String(department || 'Computer Science').trim(),
    semester: String(semester || 'Fall 2026').trim(),
    totalWeeks: Math.max(1, Math.min(30, Number(totalWeeks) || 14)),
    daysPerWeek: Math.max(1, Math.min(6, Number(daysPerWeek) || 3)),
    holidays: String(holidays || '').trim(),
    accreditationStandard: String(accreditationStandard || 'ABET').trim(),
    documents: [],
    syllabusDivision: [],
    classTests: [],
    assignments: [],
    workDiary: [],
    lessonPlans: [],
    clos: [],
    activities: [],
    questionPapers: [],
    quizzes: [],
    createdAt: now,
    updatedAt: now,
  };
  createCourseRecord(course);
  res.status(201).json({ course });
});

// Get single full course + vector metadata
app.get('/api/courses/:courseId', (req, res) => {
  const course = getCourseById(req.params.courseId);
  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  const vectors = getCourseVectors(course.id).map((v) => ({
    id: v.id,
    docId: v.docId,
    docTitle: v.docTitle,
    chunkIndex: v.chunkIndex,
    unitHint: v.unitHint,
    text: v.text,
    tokenCount: v.tokenCount,
    dimensions: v.embedding.length,
  }));
  res.json({ course, vectors });
});

// Delete course
app.delete('/api/courses/:courseId', (req, res) => {
  const deleted = deleteCourseRecord(req.params.courseId);
  if (!deleted) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ ok: true });
});

// Ingest PDF or text syllabus into RAG vector DB
app.post('/api/courses/:courseId/ingest', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const { title, sourceType, text, pdfBase64 } = req.body ?? {};
    let extractedText = typeof text === 'string' ? text.trim() : '';
    const resolvedType = sourceType === 'pdf' ? 'pdf' : 'text';

    if (resolvedType === 'pdf') {
      if (!pdfBase64 || typeof pdfBase64 !== 'string') {
        res.status(400).json({ error: 'PDF base64 payload is required.' });
        return;
      }
      extractedText = await extractTextFromPdf(pdfBase64);
    }

    if (!extractedText || extractedText.length < 40) {
      res.status(400).json({ error: 'Syllabus text is too short to index.' });
      return;
    }

    const docId = crypto.randomUUID();
    const docTitle = String(title || `${course.code} Syllabus`).trim();
    const vectorChunks = await indexCourseDocument(
      course.id,
      docId,
      docTitle,
      extractedText
    );

    const updated = updateCourse(course.id, (c) => ({
      ...c,
      documents: [
        {
          id: docId,
          courseId: course.id,
          title: docTitle,
          sourceType: resolvedType,
          charCount: extractedText.length,
          chunkCount: vectorChunks.length,
          rawText: extractedText,
          createdAt: new Date().toISOString(),
        },
        ...c.documents,
      ],
    }));

    res.status(201).json({
      course: updated,
      chunkCount: vectorChunks.length,
      docId,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Delete ingested document
app.delete('/api/courses/:courseId/documents/:docId', (req, res) => {
  const { courseId, docId } = req.params;
  deleteDocumentVectors(courseId, docId);
  const updated = updateCourse(courseId, (c) => ({
    ...c,
    documents: c.documents.filter((d) => d.id !== docId),
  }));
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

// RAG Semantic Search
app.post('/api/courses/:courseId/rag-search', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const { query, topK } = req.body ?? {};
    if (!query || typeof query !== 'string') {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }
    const results = await retrieveRelevantChunks(
      course.id,
      query,
      Math.max(1, Math.min(12, Number(topK) || 5))
    );
    res.json({ results });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Global RAG Search across syllabus, lesson plans, and question papers
app.post('/api/rag/global-search', async (req, res) => {
  try {
    const { query, courseId, category, topK } = req.body ?? {};
    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      res.status(400).json({ error: 'Search query of at least 2 characters is required.' });
      return;
    }
    const resolvedCategory =
      category === 'syllabus' || category === 'lesson-plan' || category === 'question-paper'
        ? category
        : 'all';
    const results = await globalRagSearch({
      query: query.trim(),
      courseId: typeof courseId === 'string' && courseId.trim() ? courseId.trim() : undefined,
      category: resolvedCategory,
      topK: Math.max(1, Math.min(20, Number(topK) || 10)),
    });
    res.json({ results });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Contextual RAG Chat scoped to course documents and active workflow feature
app.post('/api/courses/:courseId/rag-chat', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const { message, activeFeature, documentScope, history } = req.body ?? {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Chat message is required.' });
      return;
    }
    const safeHistory = Array.isArray(history)
      ? history
          .filter(
            (m): m is { role: 'user' | 'assistant'; content: string } =>
              Boolean(m) &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          )
          .slice(-10)
      : [];

    const result = await answerContextualRagChat({
      course,
      activeFeature: activeFeature || 'overview',
      documentScope: typeof documentScope === 'string' ? documentScope : 'all',
      message: message.trim(),
      history: safeHistory,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 1. Syllabus Division - Generate
app.post('/api/courses/:courseId/syllabus/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const totalWeeks = Math.max(1, Math.min(30, Number(req.body?.totalWeeks) || course.totalWeeks));
    const daysPerWeek = Math.max(1, Math.min(6, Number(req.body?.daysPerWeek) || course.daysPerWeek));
    const holidays = String(req.body?.holidays ?? course.holidays ?? '');
    const customText = typeof req.body?.syllabusText === 'string' ? req.body.syllabusText.trim() : '';
    const syllabusText =
      customText || course.documents.map((d) => d.rawText).join('\n\n');

    if (!syllabusText) {
      res.status(400).json({
        error: 'Upload or ingest a syllabus document first before generating a weekly division.',
      });
      return;
    }

    const weeks = await generateSyllabusDivision({
      course,
      totalWeeks,
      daysPerWeek,
      holidays,
      syllabusText,
    });

    const syllabusDivision: SyllabusWeek[] = weeks.map((w) => ({
      ...w,
      id: crypto.randomUUID(),
    }));

    const updated = updateCourse(course.id, (c) => ({
      ...c,
      totalWeeks,
      daysPerWeek,
      holidays,
      syllabusDivision,
      workDiary: buildDiaryFromSyllabus(syllabusDivision, c.workDiary, daysPerWeek),
    }));

    await indexSyllabusDivision(course.id, syllabusDivision);

    res.json({ course: updated });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 1. Syllabus Division - Save edits
app.put('/api/courses/:courseId/syllabus', async (req, res) => {
  try {
    const { syllabusDivision, totalWeeks, daysPerWeek, holidays } = req.body ?? {};
    if (!Array.isArray(syllabusDivision)) {
      res.status(400).json({ error: 'syllabusDivision array is required.' });
      return;
    }
    const updated = updateCourse(req.params.courseId, (c) => {
      const resolvedDays = Number(daysPerWeek) || c.daysPerWeek;
      return {
        ...c,
        totalWeeks: Number(totalWeeks) || syllabusDivision.length || c.totalWeeks,
        daysPerWeek: resolvedDays,
        holidays: holidays !== undefined ? String(holidays) : c.holidays,
        syllabusDivision,
        workDiary: buildDiaryFromSyllabus(syllabusDivision, c.workDiary, resolvedDays),
      };
    });
    if (!updated) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    await indexSyllabusDivision(updated.id, updated.syllabusDivision);
    res.json({ course: updated });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Class Test - Generate
app.post('/api/courses/:courseId/class-tests/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const { topic, questionCount, questionTypes, difficulty, totalMarks, durationMinutes } =
      req.body ?? {};
    const result = await generateClassTest({
      course,
      topic: String(topic || course.title),
      questionCount: Math.max(1, Math.min(30, Number(questionCount) || 5)),
      questionTypes: String(questionTypes || 'Mixed (MCQ + Short)'),
      difficulty:
        difficulty === 'Easy' || difficulty === 'Hard' ? difficulty : 'Medium',
      totalMarks: Math.max(5, Number(totalMarks) || 20),
      durationMinutes: Math.max(10, Number(durationMinutes) || 30),
    });

    const newTest: ClassTest = {
      id: crypto.randomUUID(),
      courseId: course.id,
      title: result.title,
      topic: String(topic || course.title),
      difficulty:
        difficulty === 'Easy' || difficulty === 'Hard' ? difficulty : 'Medium',
      totalMarks: Number(totalMarks) || 20,
      durationMinutes: Number(durationMinutes) || 30,
      questions: result.questions.map((q) => ({ ...q, id: crypto.randomUUID() })),
      retrievedChunks: result.retrievedChunks,
      createdAt: new Date().toISOString(),
    };

    const updated = updateCourse(course.id, (c) =>
      syncCloAssessmentMappings({
        ...c,
        classTests: [newTest, ...c.classTests],
      })
    );

    res.status(201).json({ course: updated, test: newTest });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Class Test - Update / Save edits
app.put('/api/courses/:courseId/class-tests/:testId', (req, res) => {
  const updated = updateCourse(req.params.courseId, (c) =>
    syncCloAssessmentMappings({
      ...c,
      classTests: c.classTests.map((t) =>
        t.id === req.params.testId ? { ...t, ...req.body, id: t.id } : t
      ),
    })
  );
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

// 2 & 8. Regenerate single question
app.post('/api/courses/:courseId/regenerate-question', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const { question, instruction } = req.body ?? {};
    if (!question) {
      res.status(400).json({ error: 'Question object is required.' });
      return;
    }
    const regenerated = await regenerateSingleQuestion({
      course,
      existingQuestion: question,
      instruction,
    });
    res.json({ question: { ...regenerated, id: question.id } });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Class Assignments - Generate
app.post('/api/courses/:courseId/assignments/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const { topic, assignmentType, wordCount, deadline, cloCode, bloomLevel } =
      req.body ?? {};
    const { assignment, retrievedChunks } = await generateAssignment({
      course,
      topic: String(topic || course.title),
      assignmentType: assignmentType === 'Group' ? 'Group' : 'Individual',
      wordCount: Math.max(200, Number(wordCount) || 1200),
      deadline: String(deadline || '2026-12-18'),
      cloCode: String(cloCode || course.clos[0]?.code || 'CLO-1'),
      bloomLevel: String(bloomLevel || 'Analyze'),
    });

    const newAssignment: ClassAssignment = {
      ...assignment,
      id: crypto.randomUUID(),
      courseId: course.id,
      published: false,
      retrievedChunks,
      createdAt: new Date().toISOString(),
    };

    const updated = updateCourse(course.id, (c) =>
      syncCloAssessmentMappings({
        ...c,
        assignments: [newAssignment, ...c.assignments],
      })
    );

    res.status(201).json({ course: updated, assignment: newAssignment });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Class Assignments - Update / Publish
app.put('/api/courses/:courseId/assignments/:assignmentId', (req, res) => {
  const updated = updateCourse(req.params.courseId, (c) =>
    syncCloAssessmentMappings({
      ...c,
      assignments: c.assignments.map((a) =>
        a.id === req.params.assignmentId ? { ...a, ...req.body, id: a.id } : a
      ),
    })
  );
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

// 4. Work Diary - Save edits
app.put('/api/courses/:courseId/work-diary', (req, res) => {
  const { workDiary } = req.body ?? {};
  if (!Array.isArray(workDiary)) {
    res.status(400).json({ error: 'workDiary array is required.' });
    return;
  }
  const updated = updateCourse(req.params.courseId, (c) => ({
    ...c,
    workDiary,
  }));
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

// 4. Work Diary - AI deviation analysis & makeup plan
app.post('/api/courses/:courseId/work-diary/analyze', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const entries = Array.isArray(req.body?.workDiary)
      ? (req.body.workDiary as WorkDiaryEntry[])
      : course.workDiary;

    const analysis = await analyzeWorkDiaryDeviations({ course, entries });
    const updateMap = new Map(
      analysis.updates.map((u) => [u.weekNumber, u])
    );

    const mergedDiary = entries.map((entry) => {
      const match = updateMap.get(entry.weekNumber);
      if (!match) return entry;
      return {
        ...entry,
        deviationNotes: match.deviationNotes,
        aiMakeupPlan: match.aiMakeupPlan,
        updatedAt: new Date().toISOString(),
      };
    });

    const updated = updateCourse(course.id, (c) => ({
      ...c,
      workDiary: mergedDiary,
    }));

    res.json({
      course: updated,
      overallAssessment: analysis.overallAssessment,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Lesson Plan - Generate
app.post('/api/courses/:courseId/lesson-plans/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const weekNumber = Math.max(1, Number(req.body?.weekNumber) || 1);
    const topic = String(req.body?.topic || course.title);
    const totalMinutes = Math.max(15, Number(req.body?.totalMinutes) || 60);

    const { lessonPlan, retrievedChunks } = await generateLessonPlan({
      course,
      weekNumber,
      topic,
      totalMinutes,
    });

    const created: LessonPlan = {
      ...lessonPlan,
      id: crypto.randomUUID(),
      courseId: course.id,
      retrievedChunks,
      createdAt: new Date().toISOString(),
    };

    const updated = updateCourse(course.id, (c) => ({
      ...c,
      lessonPlans: [created, ...c.lessonPlans],
    }));

    await indexLessonPlan(course.id, created);

    res.status(201).json({ course: updated, lessonPlan: created });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Lesson Plan - Update
app.put('/api/courses/:courseId/lesson-plans/:planId', async (req, res) => {
  try {
    const updated = updateCourse(req.params.courseId, (c) => ({
      ...c,
      lessonPlans: c.lessonPlans.map((lp) =>
        lp.id === req.params.planId ? { ...lp, ...req.body, id: lp.id } : lp
      ),
    }));
    if (!updated) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const savedPlan = updated.lessonPlans.find((lp) => lp.id === req.params.planId);
    if (savedPlan) {
      await indexLessonPlan(updated.id, savedPlan);
    }
    res.json({ course: updated });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Course Learning Outcomes - Generate
app.post('/api/courses/:courseId/clos/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    if (course.documents.length === 0 && course.syllabusDivision.length === 0) {
      res.status(400).json({
        error: 'Upload a syllabus document first to derive measurable CLOs.',
      });
      return;
    }

    const standard = String(
      req.body?.accreditationStandard || course.accreditationStandard || 'ABET'
    );
    const count = Math.max(3, Math.min(8, Number(req.body?.count) || 5));

    const { clos, retrievedChunks } = await generateCourseOutcomes({
      course,
      accreditationStandard: standard,
      count,
    });

    const createdClos: CourseOutcome[] = clos.map((c) => ({
      ...c,
      id: crypto.randomUUID(),
      mappedAssessments: [],
    }));

    const updated = updateCourse(course.id, (c) =>
      syncCloAssessmentMappings({
        ...c,
        accreditationStandard: standard,
        clos: createdClos,
      })
    );

    res.status(201).json({ course: updated, retrievedChunks });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Course Learning Outcomes - Save edits
app.put('/api/courses/:courseId/clos', (req, res) => {
  const { clos } = req.body ?? {};
  if (!Array.isArray(clos)) {
    res.status(400).json({ error: 'clos array is required.' });
    return;
  }
  const updated = updateCourse(req.params.courseId, (c) =>
    syncCloAssessmentMappings({
      ...c,
      clos,
    })
  );
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

// 7. Class Activities - Suggest 3
app.post('/api/courses/:courseId/activities/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const topic = String(req.body?.topic || course.title);
    const classSize = Math.max(5, Number(req.body?.classSize) || 50);
    const preferredTypes = Array.isArray(req.body?.preferredTypes)
      ? req.body.preferredTypes
      : [];

    const { activities, retrievedChunks } = await suggestClassActivities({
      course,
      topic,
      classSize,
      preferredTypes,
    });

    const created: ClassActivity[] = activities.map((act) => ({
      ...act,
      id: crypto.randomUUID(),
      courseId: course.id,
      selected: false,
      retrievedChunks,
      createdAt: new Date().toISOString(),
    }));

    const updated = updateCourse(course.id, (c) => ({
      ...c,
      activities: [...created, ...c.activities],
    }));

    res.status(201).json({ course: updated, activities: created });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Class Activities - Update / Pick
app.put('/api/courses/:courseId/activities/:activityId', (req, res) => {
  const updated = updateCourse(req.params.courseId, (c) => ({
    ...c,
    activities: c.activities.map((a) =>
      a.id === req.params.activityId ? { ...a, ...req.body, id: a.id } : a
    ),
  }));
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

// 8. Question Papers - Generate
app.post('/api/courses/:courseId/question-papers/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const {
      examType,
      durationMinutes,
      mcqCount,
      mcqMarks,
      shortCount,
      shortMarks,
      longCount,
      longMarks,
    } = req.body ?? {};

    const { paper, retrievedChunks } = await generateQuestionPaper({
      course,
      examType:
        examType === 'Midterm' || examType === 'Supplementary'
          ? examType
          : 'Final',
      durationMinutes: Math.max(30, Number(durationMinutes) || 180),
      mcqCount: Math.max(0, Number(mcqCount) || 10),
      mcqMarks: Math.max(1, Number(mcqMarks) || 1),
      shortCount: Math.max(0, Number(shortCount) || 5),
      shortMarks: Math.max(1, Number(shortMarks) || 5),
      longCount: Math.max(0, Number(longCount) || 3),
      longMarks: Math.max(1, Number(longMarks) || 10),
    });

    const created: QuestionPaper = {
      ...paper,
      id: crypto.randomUUID(),
      courseId: course.id,
      retrievedChunks,
      createdAt: new Date().toISOString(),
    };

    const updated = updateCourse(course.id, (c) =>
      syncCloAssessmentMappings({
        ...c,
        questionPapers: [created, ...c.questionPapers],
      })
    );

    await indexQuestionPaper(course.id, created);

    res.status(201).json({ course: updated, paper: created });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 8. Question Papers - Update / Shuffle
app.put('/api/courses/:courseId/question-papers/:paperId', async (req, res) => {
  try {
    const updated = updateCourse(req.params.courseId, (c) =>
      syncCloAssessmentMappings({
        ...c,
        questionPapers: c.questionPapers.map((p) =>
          p.id === req.params.paperId ? { ...p, ...req.body, id: p.id } : p
        ),
      })
    );
    if (!updated) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const savedPaper = updated.questionPapers.find((p) => p.id === req.params.paperId);
    if (savedPaper) {
      await indexQuestionPaper(updated.id, savedPaper);
    }
    res.json({ course: updated });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 9. Quiz - Generate
app.post('/api/courses/:courseId/quizzes/generate', async (req, res) => {
  try {
    const course = getCourseById(req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const {
      topic,
      questionCount,
      difficulty,
      timerPerQuestionSec,
      instantFeedback,
    } = req.body ?? {};

    const { quiz, retrievedChunks } = await generateQuiz({
      course,
      topic: String(topic || course.title),
      questionCount: Math.max(2, Math.min(25, Number(questionCount) || 10)),
      difficulty:
        difficulty === 'Easy' || difficulty === 'Hard' ? difficulty : 'Medium',
      timerPerQuestionSec: Math.max(10, Number(timerPerQuestionSec) || 30),
      instantFeedback: instantFeedback !== false,
    });

    const created: CourseQuiz = {
      ...quiz,
      id: crypto.randomUUID(),
      courseId: course.id,
      published: false,
      retrievedChunks,
      createdAt: new Date().toISOString(),
    };

    const updated = updateCourse(course.id, (c) => ({
      ...c,
      quizzes: [created, ...c.quizzes],
    }));

    res.status(201).json({ course: updated, quiz: created });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 9. Quiz - Update / Publish
app.put('/api/courses/:courseId/quizzes/:quizId', (req, res) => {
  const updated = updateCourse(req.params.courseId, (c) => ({
    ...c,
    quizzes: c.quizzes.map((q) =>
      q.id === req.params.quizId ? { ...q, ...req.body, id: q.id } : q
    ),
  }));
  if (!updated) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  res.json({ course: updated });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FacultyDesk server listening on http://localhost:${PORT}`);
  });
}

startServer();
