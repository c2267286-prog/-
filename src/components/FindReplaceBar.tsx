import React, { useState } from 'react';
import { Editor } from '@tiptap/react';
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';

interface FindReplaceBarProps {
  editor: Editor | null;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({ editor, onClose }) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);

  const findMatches = (searchQuery: string): Array<{ from: number; to: number }> => {
    if (!editor || !searchQuery) return [];
    const results: Array<{ from: number; to: number }> = [];
    const needle = caseSensitive ? searchQuery : searchQuery.toLowerCase();

    editor.state.doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      const haystack = caseSensitive ? node.text : node.text.toLowerCase();
      let idx = 0;
      while ((idx = haystack.indexOf(needle, idx)) !== -1) {
        results.push({ from: pos + idx, to: pos + idx + needle.length });
        idx += needle.length;
      }
    });
    return results;
  };

  const selectMatch = (direction: 1 | -1 = 1) => {
    if (!editor || !query) {
      setMatchCount(0);
      return;
    }
    const matches = findMatches(query);
    setMatchCount(matches.length);
    if (matches.length === 0) return;

    const nextIdx = (matchIndex + direction + matches.length) % matches.length;
    setMatchIndex(nextIdx);
    const target = matches[nextIdx];
    editor.chain().focus().setTextSelection({ from: target.from, to: target.to }).scrollIntoView().run();
  };

  const handleReplaceCurrent = () => {
    if (!editor || !query) return;
    const matches = findMatches(query);
    if (matches.length === 0) return;
    const idx = Math.min(matchIndex, matches.length - 1);
    const target = matches[idx];
    editor
      .chain()
      .focus()
      .insertContentAt({ from: target.from, to: target.to }, replacement)
      .run();
    setTimeout(() => selectMatch(1), 20);
  };

  const handleReplaceAll = () => {
    if (!editor || !query) return;
    const matches = findMatches(query);
    if (matches.length === 0) return;
    const tr = editor.state.tr;
    // Replace from end to start so positions stay valid
    for (let i = matches.length - 1; i >= 0; i--) {
      tr.insertText(replacement, matches[i].from, matches[i].to);
    }
    editor.view.dispatch(tr);
    setMatchCount(0);
    setMatchIndex(0);
  };

  return (
    <div className="no-print bg-white border-b border-zinc-200 px-4 py-2 flex flex-wrap items-center gap-2.5 text-xs shadow-xs">
      <div className="flex items-center gap-1.5 bg-zinc-100 rounded-md px-2.5 py-1.5 border border-zinc-200">
        <Search className="w-3.5 h-3.5 text-zinc-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            const m = findMatches(val);
            setMatchCount(m.length);
            setMatchIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              selectMatch(e.shiftKey ? -1 : 1);
            }
          }}
          placeholder="尋找文字..."
          className="bg-transparent focus:outline-none w-44 text-zinc-900"
          autoFocus
        />
        <span className="text-[11px] text-zinc-500 tabular-nums">
          {query ? `${matchCount > 0 ? matchIndex + 1 : 0}/${matchCount}` : ''}
        </span>
      </div>

      <button
        type="button"
        onClick={() => selectMatch(-1)}
        title="上一個符合項目"
        className="p-1.5 rounded hover:bg-zinc-100 text-zinc-600"
      >
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => selectMatch(1)}
        title="下一個符合項目"
        className="p-1.5 rounded hover:bg-zinc-100 text-zinc-600"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={() => setCaseSensitive((v) => !v)}
        className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
          caseSensitive
            ? 'bg-blue-50 border-blue-300 text-blue-700'
            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
        }`}
      >
        區分大小寫 Aa
      </button>

      <div className="h-4 w-px bg-zinc-200 mx-1" />

      <div className="flex items-center gap-1.5 bg-zinc-100 rounded-md px-2.5 py-1.5 border border-zinc-200">
        <Replace className="w-3.5 h-3.5 text-zinc-500" />
        <input
          type="text"
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
          placeholder="取代為..."
          className="bg-transparent focus:outline-none w-40 text-zinc-900"
        />
      </div>

      <button
        type="button"
        onClick={handleReplaceCurrent}
        disabled={matchCount === 0}
        className="px-2.5 py-1.5 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-medium disabled:opacity-40"
      >
        取代
      </button>
      <button
        type="button"
        onClick={handleReplaceAll}
        disabled={matchCount === 0}
        className="px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium disabled:opacity-40"
      >
        全部取代
      </button>

      <button
        type="button"
        onClick={onClose}
        className="ml-auto p-1 rounded hover:bg-zinc-100 text-zinc-500"
        title="關閉搜尋"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
