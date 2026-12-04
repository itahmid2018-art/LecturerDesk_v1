import { ChevronDown, ChevronRight, Database } from 'lucide-react';
import { useState } from 'react';
import type { RetrievedChunk } from '../types';

interface RagCitationsProps {
  chunks: RetrievedChunk[];
  label?: string;
}

export function RagCitations({ chunks, label = 'RAG Sources Retrieved' }: RagCitationsProps) {
  const [open, setOpen] = useState(false);

  if (!chunks || chunks.length === 0) return null;

  return (
    <div className="no-print border border-slate-200 rounded-lg bg-slate-50/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100/70 transition-colors rounded-lg"
      >
        <span className="flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-[#1E3A8A]" />
          <span>{label}</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-600">
            {chunks.length} syllabus chunks grounded
          </span>
        </span>
        {open ? (
          <ChevronDown className="w-4 h-4 text-slate-500" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-500" />
        )}
      </button>

      {open && (
        <div className="border-t border-slate-200 divide-y divide-slate-200 bg-white rounded-b-lg">
          {chunks.map((chunk) => (
            <div key={chunk.id} className="px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-4 mb-1">
                <span className="font-medium text-slate-800">
                  {chunk.docTitle} <span className="text-slate-400">·</span> {chunk.unitHint}
                </span>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  Chunk #{chunk.chunkIndex + 1} · Similarity {(chunk.score * 100).toFixed(1)}%
                </span>
              </div>
              <p className="text-slate-600 leading-relaxed line-clamp-3">{chunk.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
