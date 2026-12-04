import type { CourseQuiz } from '../types';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  // UTF-8 BOM ensures Excel opens unicode cleanly
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportWordDoc(filename: string, title: string, htmlBody: string): void {
  const docHtml = `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset='utf-8'>
<title>${title}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.45; color: #111827; margin: 24px; }
  h1 { font-size: 16pt; margin-bottom: 4px; color: #0F172A; }
  h2 { font-size: 13pt; margin-top: 16px; margin-bottom: 6px; border-bottom: 1px solid #CBD5E1; padding-bottom: 3px; }
  table { border-collapse: collapse; width: 100%; margin-top: 10px; margin-bottom: 14px; }
  th, td { border: 1px solid #94A3B8; padding: 6px 8px; text-align: left; font-size: 10pt; vertical-align: top; }
  th { background-color: #F1F5F9; font-weight: bold; }
  .meta { color: #475569; font-size: 10pt; margin-bottom: 14px; }
</style>
</head>
<body>${htmlBody}</body>
</html>`;
  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
  triggerDownload(blob, filename.endsWith('.doc') ? filename : `${filename}.doc`);
}

export function exportMoodleGift(quiz: CourseQuiz): void {
  const lines: string[] = [`// Moodle GIFT Export: ${quiz.title}`, `// Topic: ${quiz.topic}`, ''];
  quiz.questions.forEach((q, idx) => {
    lines.push(`::Q${idx + 1}:: ${q.question} {`);
    q.options.forEach((opt, optIdx) => {
      const prefix = optIdx === q.correctIndex ? '=' : '~';
      const feedback = optIdx === q.correctIndex ? ` #${q.explanation}` : '';
      lines.push(`  ${prefix}${opt}${feedback}`);
    });
    lines.push('}');
    lines.push('');
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  triggerDownload(
    blob,
    `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-moodle-gift.txt`
  );
}

export function exportCanvasJson(quiz: CourseQuiz): void {
  const payload = {
    schema: 'canvas-quiz-import-v1',
    title: quiz.title,
    topic: quiz.topic,
    difficulty: quiz.difficulty,
    time_limit_minutes: Math.ceil((quiz.questions.length * quiz.timerPerQuestionSec) / 60),
    show_correct_answers: quiz.instantFeedback,
    items: quiz.questions.map((q, idx) => ({
      position: idx + 1,
      question_type: 'multiple_choice_question',
      question_text: q.question,
      points_possible: 1,
      answers: q.options.map((opt, oIdx) => ({
        text: opt,
        weight: oIdx === q.correctIndex ? 100 : 0,
      })),
      neutral_comments: q.explanation,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(
    blob,
    `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-canvas.json`
  );
}

export function printDocument(): void {
  window.print();
}
