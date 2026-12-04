import { Database, FileText, Search, Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { api, type VectorMetadata } from '../lib/api';
import type { Course, RetrievedChunk } from '../types';

interface RagLibraryViewProps {
  course: Course;
  vectors: VectorMetadata[];
  onCourseUpdated: (course: Course) => Promise<void>;
}

const SAMPLE_SYLLABUS = `CS-301: Data Structures and Algorithms (14 Weeks, 3 Lectures/Week)

Unit 1: Asymptotic Analysis & Recursion (Weeks 1-2)
- Time and space complexity: Big-O, Omega, and Theta notations
- Recurrence relations: Substitution method, recursion trees, and Master Theorem
- Recursion vs iteration, call stack overhead, tail recursion optimization

Unit 2: Linear Data Structures (Weeks 3-4)
- Dynamic arrays and amortized analysis of resizing
- Singly, doubly, and circular linked lists; memory representation
- Stacks and queues: array vs linked implementations, circular queues, priority queues
- Applications: expression evaluation, monotonic stacks, BFS queues

Unit 3: Trees & Balanced Search Structures (Weeks 5-7)
- Binary trees, tree traversals (preorder, inorder, postorder, level-order)
- Binary Search Trees (BST): insertion, deletion, successor/predecessor
- AVL trees: balance factors and single/double rotations
- Red-Black trees and B-Trees for disk-backed database indexing
- Binary heaps and heapsort

Unit 4: Hashing & Graph Algorithms (Weeks 8-10)
- Hash functions, collision resolution: separate chaining and open addressing (linear, quadratic, double hashing)
- Graph representations: adjacency matrix vs adjacency list
- Graph traversals: Breadth-First Search (BFS) and Depth-First Search (DFS), topological sort
- Shortest paths: Dijkstra's algorithm, Bellman-Ford, Floyd-Warshall
- Minimum Spanning Trees: Kruskal's and Prim's algorithms with Union-Find

Unit 5: Algorithm Design Paradigms (Weeks 11-14)
- Divide and Conquer: Mergesort, Quicksort, closest pair of points
- Greedy Algorithms: Huffman coding, interval scheduling, fractional knapsack
- Dynamic Programming: memoization vs tabulation, 0/1 knapsack, longest common subsequence, edit distance
- Complexity classes P, NP, NP-Complete, and approximation strategies`;

export function RagLibraryView({
  course,
  vectors,
  onCourseUpdated,
}: RagLibraryViewProps) {
  const [docTitle, setDocTitle] = useState(`${course.code} Official Syllabus`);
  const [syllabusText, setSyllabusText] = useState('');
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [ingestSuccess, setIngestSuccess] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<RetrievedChunk[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIngestError(null);
    setIngestSuccess(null);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        setPdfFile({ name: file.name, base64 });
        setDocTitle(file.name.replace(/\.pdf$/i, ''));
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setPdfFile(null);
        setSyllabusText(String(reader.result || ''));
        setDocTitle(file.name.replace(/\.[^.]+$/, ''));
      };
      reader.readAsText(file);
    }
  };

  const handleIngest = async (e: FormEvent) => {
    e.preventDefault();
    setIngesting(true);
    setIngestError(null);
    setIngestSuccess(null);

    try {
      const res = await api.ingestDocument(course.id, {
        title: docTitle || `${course.code} Syllabus`,
        sourceType: pdfFile ? 'pdf' : 'text',
        pdfBase64: pdfFile?.base64,
        text: pdfFile ? undefined : syllabusText,
      });
      await onCourseUpdated(res.course);
      setPdfFile(null);
      setSyllabusText('');
      setIngestSuccess(
        `Indexed "${docTitle}" into ${res.chunkCount} semantic vector chunks using gemini-embedding-2.`
      );
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : 'Failed to ingest document.');
    } finally {
      setIngesting(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    try {
      const res = await api.deleteDocument(course.id, docId);
      await onCourseUpdated(res.course);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await api.ragSearch(course.id, query.trim(), 5);
      setSearchResults(res.results);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Course Library & RAG Vector Database
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload syllabus PDFs or markdown text. Documents are chunked by unit and embedded with{' '}
          <span className="font-mono text-xs text-slate-800">gemini-embedding-2</span> for grounded retrieval across all 9 workflows.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload & Index Form */}
        <form
          onSubmit={handleIngest}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Ingest Syllabus or Reference Material
            </h2>
            <button
              type="button"
              onClick={() => {
                setPdfFile(null);
                setDocTitle(`${course.code} Sample Syllabus`);
                setSyllabusText(SAMPLE_SYLLABUS);
              }}
              className="text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              Insert Sample Syllabus Text
            </button>
          </div>

          {ingestError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {ingestError}
            </div>
          )}
          {ingestSuccess && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
              {ingestSuccess}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Document Title
            </label>
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Upload Syllabus PDF or Text File
            </label>
            <label className="flex items-center justify-center gap-3 px-4 py-4 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100/70 cursor-pointer transition-colors">
              <Upload className="w-4 h-4 text-slate-500" />
              <span className="text-xs font-medium text-slate-700">
                {pdfFile
                  ? `PDF selected: ${pdfFile.name} (ready for Gemini extraction)`
                  : 'Choose .pdf, .txt, or .md file'}
              </span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {!pdfFile && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Or Paste Syllabus Content Directly
              </label>
              <textarea
                rows={8}
                value={syllabusText}
                onChange={(e) => setSyllabusText(e.target.value)}
                placeholder="Paste units, weekly topics, readings, and course objectives..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              {pdfFile ? 'PDF parsed via Gemini + indexed' : `${syllabusText.length} characters`}
            </span>
            <button
              type="submit"
              disabled={ingesting || (!pdfFile && syllabusText.trim().length < 40)}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-50"
            >
              {ingesting ? 'Extracting & Embedding...' : 'Index into Vector DB'}
            </button>
          </div>
        </form>

        {/* Live Semantic Search Tester */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Semantic RAG Retrieval Tester
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {vectors.length} vectors indexed
            </span>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Query vector store (e.g. AVL rotations, dynamic programming)..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
              />
            </div>
            <button
              type="submit"
              disabled={searching || vectors.length === 0}
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {searching ? 'Searching...' : 'Retrieve'}
            </button>
          </form>

          {searchError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {searchError}
            </div>
          )}

          {searchResults === null ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
              <Database className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-xs text-slate-500">
                {vectors.length === 0
                  ? 'Index a document on the left to populate the vector store.'
                  : 'Enter a topic query above to inspect top-K cosine similarity matches.'}
              </p>
            </div>
          ) : searchResults.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No matching chunks found.</p>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-80 overflow-y-auto">
              {searchResults.map((chunk) => (
                <div key={chunk.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {chunk.unitHint} <span className="text-slate-400">·</span> #{chunk.chunkIndex + 1}
                    </span>
                    <span className="font-mono tabular-nums text-[#1E3A8A] font-medium">
                      {(chunk.score * 100).toFixed(1)}% match
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{chunk.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Indexed Documents & Chunk Table */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Indexed Course Documents ({course.documents.length})
        </h2>

        {course.documents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <FileText className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-600">No syllabus documents indexed yet for {course.code}.</p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
            {course.documents.map((doc) => (
              <div
                key={doc.id}
                className="px-5 py-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{doc.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    {doc.sourceType.toUpperCase()} · {doc.chunkCount} chunks ·{' '}
                    {doc.charCount.toLocaleString()} chars · Added{' '}
                    {new Date(doc.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDoc(doc.id)}
                  className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  title="Remove document and its vector chunks"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {vectors.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                Vector Index Inspector
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {vectors[0]?.dimensions ?? 0}-dim embeddings · {vectors.length} chunks
              </span>
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">#</th>
                    <th className="px-4 py-2.5 font-medium">Unit / Section Hint</th>
                    <th className="px-4 py-2.5 font-medium">Chunk Preview</th>
                    <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {vectors.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                        {v.chunkIndex + 1}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                        {v.unitHint}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-xl truncate">
                        {v.text}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 text-right">
                        {v.tokenCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
