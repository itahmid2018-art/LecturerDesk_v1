# Lecturer Assistant

User Workflow with interaction on each feature:

# 1\. Syllabus Division

Workflow:

1. Upload syllabus PDF \+ specify total weeks/days.  
2. AI analyzes syllabus → identifies topics/subtopics.  
3. AI divides content evenly across weeks, considering complexity.  
4. User reviews/edit the division table.  
5. Export as CSV/Excel or save to course.  
6. AI Prompt Strategy: Extract topics → Estimate reading time per topic → Distribute across weeks → Respect weekends/holidays.

# 2\. Class Test

Workflow:

1. Select course → Choose "Generate Class Test."  
2. Specify: Number of questions, type (MCQ/Short/Long), difficulty, marks distribution.  
3. AI retrieves relevant syllabus chunks via RAG.  
4. AI generates questions \+ answer key.  
5. User previews, edits, re-generates specific questions.  
6. Export as PDF/Word.  
7. AI Prompt Strategy: "Generate 5 MCQs on \[topic\] at \[difficulty\] level. Provide 4 options, correct answer, and explanation."

# 3\. Class Assignments

Workflow:

1. Select course → Choose "Generate Assignment."  
2. Specify: Type (individual/group), word count, deadline, learning outcome to assess.  
3. AI generates assignment briefs \+ rubric.  
4. User reviews/edits.  
5. Export/Publish to students.  
6. AI Prompt Strategy: "Create an assignment on \[topic\] that assesses \[Bloom's level\]. Include instructions, deliverables, and a grading rubric."

# 4\. Work Diary Preparation

Workflow:

1. Auto-generated from Syllabus Division \+ actual classes conducted.  
2. The lecturer marks each week as "Completed/Partial/Not Done."  
3. AI logs deviations and suggests makeup plans.  
4. Export as official work diary format.  
5. AI Prompt Strategy: "Compare planned vs. actual progress. Highlight gaps and suggest remedial actions.

# 5\. Lesson Plan Preparation

Workflow:

1. Select week/topic from Syllabus Division.  
2. AI generates lesson plans: Objectives, intro activity, main content, examples, summary, homework.  
3. User edits duration per section, adds resources.  
4. Save/Export.  
5. AI Prompt Strategy: "Create a 60-minute lesson plan on \[topic\]. Include learning objectives (Bloom's), engaging activities, and assessment checks."

# 6\. Course Learning Outcomes (CLOs)

Workflow:

1. Upload syllabus.  
2. AI extracts topics → Maps to Bloom's Taxonomy → Generates measurable CLOs.  
3. User reviews/edits CLOs.  
4. System maps each CLO to assessments (tests, assignments, exams).  
5. AI Prompt Strategy: "Generate 5-6 CLOs for this syllabus using action verbs from Bloom's Taxonomy. Ensure they are measurable and aligned with \[accreditation standard\]."

# 7\. Class Activities

Workflow:

1. Select topic → Choose "Suggest Activities."  
2. AI suggests: Group discussions, case studies, quizzes, mini-projects, debates.  
3. User picks/edits → Gets detailed activity sheet.  
4. Export.  
5. AI Prompt Strategy: "Suggest 3 interactive activities for \[topic\] suitable for 50 students. Include instructions, time allocation, and expected outcomes."

# 8\. Question Papers

Workflow:

1. Select course → Choose "Generate Question Paper."  
2. Specify: Exam type (midterm/final), total marks, duration, question distribution (Section A: MCQ, Section B: Short, Section C: Long).  
3. AI generates balanced paper covering all units.  
4. User previews, shuffles questions, adjusts difficulty.  
5. Export as formatted PDF.  
6. AI Prompt Strategy: "Generate a 100-mark exam paper. Section A: 10 MCQs (1 mark each), Section B: 5 short answers (5 marks each), Section C: 3 long answers (10 marks each). Cover all units proportionally."

# 9\. Quiz

Workflow:

1. Select topic/chapter → Choose "Generate Quiz."  
2. Specify: Number of questions, timer per question, instant feedback yes/no.  
3. AI generates a quiz with explanations.  
4. Export as a printable quiz or integrate with LMS (Moodle/Canvas).  
5. (Optional) Publish as interactive web quiz for students.  
6. AI Prompt Strategy: "Generate a 10-question quiz on \[topic\]. Each question should have 4 options, correct answer, and a 1-sentence explanation. Difficulty: Medium."

