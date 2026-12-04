# FacultyDesk (LecturerDesk)

A full-stack university lecturer workbench that pairs a persistent Retrieval-Augmented Generation (RAG) vector index with 9 structured teaching workflows. Every generated test, lesson plan, syllabus schedule, assignment, and exam stays grounded in your uploaded course documents and tracks completion across the semester.

## Target Audience

- **University Lecturers & Professors**: Prepare weekly teaching schedules, lesson plans, assignments, class tests, and end-of-term question papers from a single syllabus upload.
- **Teaching Assistants & Lab Instructors**: Draft classroom activities, run timed interactive quizzes, and pull quick answers from course materials during prep.
- **Department Coordinators & Accreditation Leads**: Maintain Course Learning Outcomes (CLOs), verify assessment-to-CLO coverage, and audit weekly work-diary completion against planned topics (ABET and outcome-based frameworks).

## Features

### RAG Vector Database & Search
- **Document Ingestion**: Upload PDF syllabi (extracted natively via Gemini) or paste raw syllabus text. Documents are split into unit-aware chunks, embedded with `gemini-embedding-2`, and stored in `.data/faculty-desk-db.json`.
- **Global Header Search (`⌘K` / `Ctrl+K`)**: Search across indexed syllabus documents, generated lesson plans, and question papers with category and course filters.
- **Contextual RAG Chat Drawer**: Ask questions from the bottom-right dock while working in any tab. Scope retrieval to all sources, a category (`Syllabus`, `Lesson Plans`, `Question Papers`), or a single document; responses adapt to the active workflow tab and include source citations.
- **Quick Actions Dock**: One-click bottom-right shortcuts to jump directly to common tasks such as generating a quiz or updating the work diary.
- **Overview & Automated Status Tracker**: Displays semester completion metrics, document chunk counts, CLO mapping coverage, and work-diary deviations per course.

### 9 Integrated Teaching Workflows
1. **Syllabus Division**: Splits a syllabus across semester weeks based on classes per week and scheduled holidays, automatically syncing weekly topics into the Work Diary.
2. **Class Test**: Generates timed class tests (MCQ, short answer, or mixed) aligned to CLOs, with per-question regeneration and editable marks.
3. **Class Assignments**: Creates individual or group briefs with word targets, deadlines, Bloom's taxonomy levels, grading rubrics, and publish status toggles.
4. **Work Diary**: Tracks planned versus covered topics each week, logs classes conducted, and generates AI deviation notes and make-up plans for missed sessions.
5. **Lesson Plan**: Builds minute-by-minute lecture outlines for any week and indexes saved plans into the RAG search index.
6. **Course Outcomes (CLOs)**: Derives measurable CLOs for your chosen accreditation standard and automatically maps generated tests, assignments, and exam questions to each outcome.
7. **Class Activities**: Suggests 3 interactive classroom exercises tailored to a topic, class size, and preferred format, with selection tracking.
8. **Question Papers**: Generates multi-section Midterm, Final, or Supplementary exam papers with configurable section counts/marks, question shuffling, per-question regeneration, and RAG indexing.
9. **Quiz**: Builds timed quizzes with an in-app interactive runner, optional instant feedback, and LMS exports.

### Export Formats
- **CSV (UTF-8 BOM)** for spreadsheet-ready tables
- **Word (`.doc`)** for printable formatted handouts and papers
- **Moodle GIFT (`.txt`)** and **Canvas JSON** for quiz imports
- **Print View** with print-specific CSS that hides navigation and overlays

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion
- **Backend**: Node.js, Express, `tsx`, file-backed JSON + vector store (`.data/faculty-desk-db.json`)
- **AI & Embeddings**: `@google/genai` (`gemini-4-hydrogen` for PDF parsing, structured workflow generation, and RAG chat; `gemini-embedding-2` for embeddings)

## Local Setup

### Prerequisites
- Node.js 22+ (or Node.js 20 LTS)
- npm
- A valid Gemini API key (see below)

### 1. Get Your Own Gemini API Key (For Testers)
Each tester needs a personal Gemini API key to run PDF extraction, vector embeddings (`gemini-embedding-2`), and workflow generation (`gemini-4-hydrogen`):

1. Open **Google AI Studio**: [https://aistudio.google.com/](https://aistudio.google.com/) and sign in with your Google account.
2. Go directly to the **API Keys** page at [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey) (or click **Get API key** in the left navigation).
3. Click **Create API key**.
4. Choose an existing Google Cloud project or let AI Studio create a new project for you.
5. Copy the generated key immediately and keep it private (never commit `.env` or paste keys into public issues; `.gitignore` already excludes `.env*`).
6. If you run into quota limits or want to restrict your key, check the official guide: [https://ai.google.dev/gemini-api/docs/api-key](https://ai.google.dev/gemini-api/docs/api-key).

> **Testing inside Google AI Studio Preview?** Instead of editing `.env`, open **Settings > Secrets** in the AI Studio UI and set `GEMINI_API_KEY` there.

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and paste your Gemini API key:
```bash
cp .env.example .env
```

Edit `.env`:
```env
GEMINI_API_KEY="your-actual-gemini-api-key"
APP_URL="http://localhost:3000"
```

### 4. Start the Development Server
```bash
npm run dev
```
This starts Express with Vite middleware on `http://localhost:3000`. All course data and vector embeddings persist locally to `.data/faculty-desk-db.json`.

### 5. Production Build & Run
```bash
npm run build
NODE_ENV=production npm start
```
`vite build` outputs the frontend bundle to `dist/`, and `npm start` serves both the API routes and the built SPA on port `3000`.

## Testing

### Static Type Check & Build Verification
Run TypeScript checking and verify the production bundle compiles without errors:
```bash
npm run lint
npm run build
```

### API Smoke Tests
With the server running on `http://localhost:3000`, verify core endpoints:
```bash
# 1. Verify frontend and course list endpoint
curl -s -o /dev/null -w "GET / -> %{http_code}\n" http://localhost:3000/
curl -s http://localhost:3000/api/courses

# 2. Verify validation on missing course for RAG chat (expects HTTP 404)
curl -s -w "\nHTTP %{http_code}\n" \
  -X POST -H "Content-Type: application/json" \
  -d '{"message":"Summarize week 1","activeFeature":"overview"}' \
  http://localhost:3000/api/courses/nonexistent/rag-chat
```

### End-to-End Manual Workflow Checklist
1. **Create Course**: Open `http://localhost:3000`, create a course (code, title, department, semester, weeks, days/week), and select it.
2. **Ingest Syllabus**: Open **RAG Vector Library**, upload a syllabus PDF or paste text, and confirm chunk count updates in the vector list.
3. **Generate Syllabus & CLOs**: Run **1. Syllabus Division** and **6. Course Outcomes**, then confirm **4. Work Diary** populates automatically with weekly entries.
4. **Generate Assessments**: Generate a **Class Test**, **Lesson Plan**, **Question Paper**, and **Quiz**; verify each includes grounded `RagCitations` and exports cleanly (CSV / `.doc` / Moodle GIFT / Canvas JSON).
5. **Search & Chat**: Press `⌘K` (or `Ctrl+K`) to test global RAG search across syllabus, lesson plans, and question papers, then open **RAG Chat** from the bottom-right dock to verify document-scoped and feature-aware answers.
