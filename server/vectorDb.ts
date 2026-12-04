import crypto from 'crypto';
import type {
  Course,
  GlobalSearchResult,
  LessonPlan,
  QuestionPaper,
  RagSourceCategory,
  RetrievedChunk,
  SyllabusWeek,
  VectorChunk,
  WorkflowTab,
} from '../src/types.ts';
import { getAiClient } from './geminiClient.ts';
import { getCourseVectors, readDb, replaceDocumentVectors } from './store.ts';

interface RawChunk {
  text: string;
  unitHint: string;
  chunkIndex: number;
  tokenCount: number;
}

export function chunkAcademicText(rawText: string): RawChunk[] {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .trim();

  if (!normalized) return [];

  const lines = normalized.split('\n');
  const chunks: RawChunk[] = [];
  let currentUnit = 'General Syllabus';
  let buffer = '';
  let chunkIndex = 0;

  const headingRegex =
    /^(unit|module|week|chapter|section|topic|part)\s*[\dIVXivx.:-]+.*$/i;

  const flushBuffer = (carryOverlap: boolean) => {
    const trimmed = buffer.trim();
    if (trimmed.length < 30) return;
    chunks.push({
      text: trimmed,
      unitHint: currentUnit,
      chunkIndex: chunkIndex++,
      tokenCount: Math.ceil(trimmed.split(/\s+/).length * 1.3),
    });
    if (carryOverlap && trimmed.length > 100) {
      buffer = trimmed.slice(-90) + '\n';
    } else {
      buffer = '';
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (buffer.length >= 420) {
        flushBuffer(true);
      }
      continue;
    }

    if (headingRegex.test(line) || (line.startsWith('#') && line.length < 100)) {
      if (buffer.trim().length > 80) {
        flushBuffer(false);
      }
      currentUnit = line.replace(/^#+\s*/, '').slice(0, 72);
    }

    buffer += (buffer.endsWith('\n') || buffer.length === 0 ? '' : ' ') + line + '\n';

    if (buffer.length >= 520) {
      flushBuffer(true);
    }
  }

  if (buffer.trim().length > 0) {
    const trimmed = buffer.trim();
    if (chunks.length === 0 || trimmed.length >= 30) {
      chunks.push({
        text: trimmed,
        unitHint: currentUnit,
        chunkIndex: chunkIndex++,
        tokenCount: Math.ceil(trimmed.split(/\s+/).length * 1.3),
      });
    } else if (chunks.length > 0) {
      const prev = chunks[chunks.length - 1];
      prev.text = `${prev.text}\n${trimmed}`;
      prev.tokenCount = Math.ceil(prev.text.split(/\s+/).length * 1.3);
    }
  }

  return chunks;
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ai = getAiClient();
  const vectors: number[][] = [];
  const BATCH_SIZE = 16;

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const slice = texts.slice(i, i + BATCH_SIZE);
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: slice,
    });
    const embeddings = result.embeddings ?? [];
    for (let j = 0; j < slice.length; j++) {
      const values = embeddings[j]?.values;
      if (!values || values.length === 0) {
        throw new Error('Embedding model returned empty vector values.');
      }
      vectors.push(values);
    }
  }

  return vectors;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export interface IndexMetadata {
  sourceCategory?: RagSourceCategory;
  targetTab?: WorkflowTab;
  itemId?: string;
}

export async function indexCourseDocument(
  courseId: string,
  docId: string,
  docTitle: string,
  rawText: string,
  metadata?: IndexMetadata
): Promise<VectorChunk[]> {
  const rawChunks = chunkAcademicText(rawText);
  if (rawChunks.length === 0) {
    throw new Error('Document contains no extractable text to index.');
  }

  const embeddings = await embedBatch(
    rawChunks.map((c) => `[${c.unitHint}] ${c.text}`)
  );

  const vectorChunks: VectorChunk[] = rawChunks.map((chunk, idx) => ({
    id: crypto.randomUUID(),
    courseId,
    docId,
    docTitle,
    chunkIndex: chunk.chunkIndex,
    unitHint: chunk.unitHint,
    text: chunk.text,
    tokenCount: chunk.tokenCount,
    embedding: embeddings[idx],
    sourceCategory: metadata?.sourceCategory ?? 'syllabus',
    targetTab: metadata?.targetTab ?? 'rag',
    itemId: metadata?.itemId,
  }));

  replaceDocumentVectors(courseId, docId, vectorChunks);
  return vectorChunks;
}

export async function indexSyllabusDivision(
  courseId: string,
  weeks: SyllabusWeek[]
): Promise<void> {
  const docId = 'syllabus-division';
  if (weeks.length === 0) {
    replaceDocumentVectors(courseId, docId, []);
    return;
  }
  const text = weeks
    .map(
      (w) =>
        `Week ${w.weekNumber} (${w.dateRange}) - ${w.unit}\nTopics: ${w.topics.join(', ')}\nSubtopics: ${w.subtopics.join(', ')}\nNotes: ${w.notes}`
    )
    .join('\n\n');

  await indexCourseDocument(courseId, docId, 'Weekly Syllabus Division', text, {
    sourceCategory: 'syllabus',
    targetTab: 'syllabus',
  });
}

export async function indexLessonPlan(
  courseId: string,
  plan: LessonPlan
): Promise<void> {
  const docId = `lesson-plan:${plan.id}`;
  const text = [
    `Week ${plan.weekNumber}: ${plan.topic} (${plan.totalMinutes} mins)`,
    `Learning Objectives: ${plan.objectives.join('; ')}`,
    ...plan.sections.map(
      (s) =>
        `Section ${s.title} (${s.activityType}, ${s.durationMinutes} mins)\n${s.content}\nInstructor Notes: ${s.instructorNotes}`
    ),
    `Worked Examples: ${plan.examples.join(' | ')}`,
    `Summary: ${plan.summary}`,
    `Assessment Check: ${plan.assessmentCheck}`,
    `Homework: ${plan.homework}`,
    `Resources: ${plan.resources.join(', ')}`,
  ].join('\n\n');

  await indexCourseDocument(
    courseId,
    docId,
    `Week ${plan.weekNumber} Lesson Plan: ${plan.topic}`,
    text,
    {
      sourceCategory: 'lesson-plan',
      targetTab: 'lesson-plan',
      itemId: plan.id,
    }
  );
}

export async function indexQuestionPaper(
  courseId: string,
  paper: QuestionPaper
): Promise<void> {
  const docId = `question-paper:${paper.id}`;
  const text = [
    `${paper.title} (${paper.examType}, ${paper.totalMarks} marks, ${paper.durationMinutes} mins)`,
    ...paper.sections.map(
      (sec) =>
        `${sec.name}: ${sec.instructions}\n` +
        sec.questions
          .map(
            (q, i) =>
              `Q${i + 1} [${q.marks}m · ${q.cloCode} · ${q.topic}]: ${q.question}${
                q.options.length > 0 ? ` Options: ${q.options.join(' | ')}` : ''
              }`
          )
          .join('\n')
    ),
  ].join('\n\n');

  await indexCourseDocument(courseId, docId, paper.title, text, {
    sourceCategory: 'question-paper',
    targetTab: 'question-paper',
    itemId: paper.id,
  });
}

export async function syncCourseSearchVectors(course: Course): Promise<void> {
  const existingVectors = getCourseVectors(course.id);
  const indexedDocIds = new Set(existingVectors.map((v) => v.docId));

  if (course.syllabusDivision.length > 0 && !indexedDocIds.has('syllabus-division')) {
    await indexSyllabusDivision(course.id, course.syllabusDivision);
  }
  for (const plan of course.lessonPlans) {
    if (!indexedDocIds.has(`lesson-plan:${plan.id}`)) {
      await indexLessonPlan(course.id, plan);
    }
  }
  for (const paper of course.questionPapers) {
    if (!indexedDocIds.has(`question-paper:${paper.id}`)) {
      await indexQuestionPaper(course.id, paper);
    }
  }
}

function scoreChunks(
  chunks: VectorChunk[],
  query: string,
  queryVector: number[]
): Array<{ chunk: VectorChunk; score: number }> {
  const queryTerms = query
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 2);

  const scored = chunks.map((chunk) => {
    const semantic = cosineSimilarity(queryVector, chunk.embedding);
    const lowerText = `${chunk.docTitle} ${chunk.unitHint} ${chunk.text}`.toLowerCase();
    const lexicalHits = queryTerms.reduce(
      (acc, term) => (lowerText.includes(term) ? acc + 1 : acc),
      0
    );
    const lexicalBoost =
      queryTerms.length > 0
        ? Math.min(0.12, (lexicalHits / queryTerms.length) * 0.12)
        : 0;
    return {
      chunk,
      score: Number(Math.min(0.999, semantic + lexicalBoost).toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export async function retrieveRelevantChunks(
  courseId: string,
  query: string,
  topK = 5
): Promise<RetrievedChunk[]> {
  const courseVectors = getCourseVectors(courseId).filter(
    (v) => !v.sourceCategory || v.sourceCategory === 'syllabus'
  );
  if (courseVectors.length === 0) {
    return [];
  }

  const [queryVector] = await embedBatch([query]);
  const scored = scoreChunks(courseVectors, query, queryVector);

  return scored.slice(0, Math.min(topK, scored.length)).map(({ chunk, score }) => ({
    id: chunk.id,
    docTitle: chunk.docTitle,
    unitHint: chunk.unitHint,
    chunkIndex: chunk.chunkIndex,
    text: chunk.text,
    score,
  }));
}

export async function retrieveDiverseUnitChunks(
  courseId: string,
  topPerUnit = 2,
  maxTotal = 10
): Promise<RetrievedChunk[]> {
  const courseVectors = getCourseVectors(courseId).filter(
    (v) => !v.sourceCategory || v.sourceCategory === 'syllabus'
  );
  if (courseVectors.length === 0) return [];

  const byUnit = new Map<string, VectorChunk[]>();
  for (const chunk of courseVectors) {
    const arr = byUnit.get(chunk.unitHint) ?? [];
    arr.push(chunk);
    byUnit.set(chunk.unitHint, arr);
  }

  const selected: RetrievedChunk[] = [];
  for (const [, chunks] of byUnit) {
    for (const chunk of chunks.slice(0, topPerUnit)) {
      selected.push({
        id: chunk.id,
        docTitle: chunk.docTitle,
        unitHint: chunk.unitHint,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        score: 1,
      });
      if (selected.length >= maxTotal) return selected;
    }
  }
  return selected;
}

export async function globalRagSearch(params: {
  query: string;
  courseId?: string;
  category?: 'all' | RagSourceCategory;
  topK?: number;
}): Promise<GlobalSearchResult[]> {
  const dbSnapshot = readDb();
  const targetCourses = params.courseId
    ? dbSnapshot.courses.filter((c) => c.id === params.courseId)
    : dbSnapshot.courses;

  for (const course of targetCourses) {
    await syncCourseSearchVectors(course);
  }

  const freshDb = readDb();
  const courseMap = new Map(freshDb.courses.map((c) => [c.id, c]));

  const candidateVectors = freshDb.vectors.filter((v) => {
    if (params.courseId && v.courseId !== params.courseId) return false;
    const cat: RagSourceCategory = v.sourceCategory ?? 'syllabus';
    if (params.category && params.category !== 'all' && cat !== params.category) {
      return false;
    }
    return true;
  });

  if (candidateVectors.length === 0) {
    return [];
  }

  const [queryVector] = await embedBatch([params.query]);
  const scored = scoreChunks(candidateVectors, params.query, queryVector);
  const limit = Math.max(1, Math.min(20, params.topK ?? 8));

  return scored.slice(0, Math.min(limit, scored.length)).map(({ chunk, score }) => {
    const course = courseMap.get(chunk.courseId);
    const sourceCategory: RagSourceCategory = chunk.sourceCategory ?? 'syllabus';
    const defaultTab: WorkflowTab =
      sourceCategory === 'lesson-plan'
        ? 'lesson-plan'
        : sourceCategory === 'question-paper'
          ? 'question-paper'
          : chunk.docId === 'syllabus-division'
            ? 'syllabus'
            : 'rag';
    return {
      id: chunk.id,
      courseId: chunk.courseId,
      courseCode: course?.code ?? 'COURSE',
      courseTitle: course?.title ?? '',
      docTitle: chunk.docTitle,
      unitHint: chunk.unitHint,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      score,
      sourceCategory,
      targetTab: chunk.targetTab ?? defaultTab,
      itemId: chunk.itemId,
    };
  });
}

export async function retrieveContextChunksForChat(params: {
  course: Course;
  query: string;
  documentScope?: string;
  topK?: number;
}): Promise<RetrievedChunk[]> {
  await syncCourseSearchVectors(params.course);

  const scope = params.documentScope || 'all';
  const courseVectors = getCourseVectors(params.course.id).filter((v) => {
    if (scope === 'all') return true;
    if (scope === 'syllabus' || scope === 'lesson-plan' || scope === 'question-paper') {
      return (v.sourceCategory ?? 'syllabus') === scope;
    }
    return v.docId === scope;
  });

  if (courseVectors.length === 0) {
    return [];
  }

  const [queryVector] = await embedBatch([params.query]);
  const scored = scoreChunks(courseVectors, params.query, queryVector);
  const limit = Math.max(1, Math.min(10, params.topK ?? 6));

  return scored.slice(0, Math.min(limit, scored.length)).map(({ chunk, score }) => ({
    id: chunk.id,
    docTitle: chunk.docTitle,
    unitHint: chunk.unitHint,
    chunkIndex: chunk.chunkIndex,
    text: chunk.text,
    score,
  }));
}

