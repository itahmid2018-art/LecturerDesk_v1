import fs from 'fs';
import path from 'path';
import type { Course, VectorChunk } from '../src/types.ts';

interface PersistedDatabase {
  courses: Course[];
  vectors: VectorChunk[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'faculty-desk-db.json');

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: PersistedDatabase = { courses: [], vectors: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  }
}

export function readDb(): PersistedDatabase {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as PersistedDatabase;
    return {
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      vectors: Array.isArray(parsed.vectors) ? parsed.vectors : [],
    };
  } catch {
    return { courses: [], vectors: [] };
  }
}

export function writeDb(db: PersistedDatabase): void {
  ensureStoreFile();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function getCourseById(courseId: string): Course | undefined {
  const db = readDb();
  return db.courses.find((c) => c.id === courseId);
}

export function updateCourse(
  courseId: string,
  updater: (course: Course) => Course
): Course | null {
  const db = readDb();
  const idx = db.courses.findIndex((c) => c.id === courseId);
  if (idx === -1) return null;
  const updated = updater(db.courses[idx]);
  updated.updatedAt = new Date().toISOString();
  db.courses[idx] = updated;
  writeDb(db);
  return updated;
}

export function createCourseRecord(course: Course): Course {
  const db = readDb();
  db.courses.unshift(course);
  writeDb(db);
  return course;
}

export function deleteCourseRecord(courseId: string): boolean {
  const db = readDb();
  const before = db.courses.length;
  db.courses = db.courses.filter((c) => c.id !== courseId);
  db.vectors = db.vectors.filter((v) => v.courseId !== courseId);
  if (db.courses.length === before) return false;
  writeDb(db);
  return true;
}

export function getCourseVectors(courseId: string): VectorChunk[] {
  const db = readDb();
  return db.vectors.filter((v) => v.courseId === courseId);
}

export function replaceDocumentVectors(
  courseId: string,
  docId: string,
  newChunks: VectorChunk[]
): void {
  const db = readDb();
  db.vectors = db.vectors.filter(
    (v) => !(v.courseId === courseId && v.docId === docId)
  );
  db.vectors.push(...newChunks);
  writeDb(db);
}

export function deleteDocumentVectors(courseId: string, docId: string): void {
  const db = readDb();
  db.vectors = db.vectors.filter(
    (v) => !(v.courseId === courseId && v.docId === docId)
  );
  writeDb(db);
}
