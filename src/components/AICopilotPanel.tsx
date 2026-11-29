import React, { useEffect, useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  Check,
  Copy,
  FileCheck2,
  Loader2,
  PenLine,
  Replace,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AIAuditReport, AITaskAction } from '../types/editor';

interface AICopilotPanelProps {
  editor: Editor | null;
  documentTitle: string;
  externalTask: { action: AITaskAction; text: string; nonce: number } | null;
}

const SELECTION_ACTIONS: Array<{ action: AITaskAction; label: string }> = [
  { action: 'polish', label: '潤飾提升' },
  { action: 'proofread', label: '校對錯字' },
  { action: 'expand', label: '擴寫深化' },
  { action: 'summarize', label: '精簡摘要' },
  { action: 'tone_academic', label: '學術語氣' },
  { action: 'tone_executive', label: '商業簡報' },
  { action: 'tone_literary', label: '文學敘事' },
  { action: 'tone_concise', label: '極簡有力' },
  { action: 'translate_en', label: '譯為英文' },
  { action: 'translate_ja', label: '譯為日文' },
  { action: 'translate_zh', label: '譯為繁中' },
];

export const AICopilotPanel: React.FC<AICopilotPanelProps> = ({
  editor,
  documentTitle,
  externalTask,
}) => {
  const [selectedText, setSelectedText] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [auditing, setAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<AIAuditReport | null>(null);

  // Sync current editor selection
  useEffect(() => {
    if (!editor) return;
    const updateSel = () => {
      const { from, to } = editor.state.selection;
      const txt = editor.state.doc.textBetween(from, to, '\n').trim();
      setSelectedText(txt);
    };
    updateSel();
    editor.on('selectionUpdate', updateSel);
    return () => {
      editor.off('selectionUpdate', updateSel);
    };
  }, [editor]);

  const runAIStream = async (action: AITaskAction, textOverride?: string, promptOverride?: string) => {
    if (!editor) return;
    setErrorMsg(null);
    setAiOutput('');
    setStreaming(true);

    const fullContext = editor.getText();
    const targetText = textOverride ?? selectedText;

    try {
      const response = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          text: targetText,
          customPrompt: promptOverride ?? customPrompt,
          fullContext,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `AI 請求失敗 (${response.status})`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('無法讀取串流回應');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr) continue;
          const parsed = JSON.parse(payloadStr) as { chunk?: string; done?: boolean; error?: string };
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.chunk) {
            setAiOutput((prev) => prev + parsed.chunk);
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI 生成發生錯誤');
    } finally {
      setStreaming(false);
    }
  };

  // Trigger from BubbleMenu selection actions
  useEffect(() => {
    if (externalTask && externalTask.text) {
      setSelectedText(externalTask.text);
      runAIStream(externalTask.action, externalTask.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalTask?.nonce]);

  const handleReplaceSelection = () => {
    if (!editor || !aiOutput.trim()) return;
    const cleaned = aiOutput.trim();
    editor.chain().focus().insertContent(cleaned).run();
  };

  const handleInsertAtCursor = () => {
    if (!editor || !aiOutput.trim()) return;
    const { to } = editor.state.selection;
    editor.chain().focus().setTextSelection(to).insertContent(`\n${aiOutput.trim()}`).run();
  };

  const handleCopyOutput = async () => {
    if (!aiOutput.trim()) return;
    const plain = aiOutput.replace(/<[^>]+>/g, '');
    await navigator.clipboard.writeText(plain);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRunAudit = async () => {
    if (!editor) return;
    setErrorMsg(null);
    setAuditing(true);
    setAuditReport(null);
    try {
      const res = await fetch('/api/ai/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: documentTitle,
          contentText: editor.getText(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '審稿診斷失敗');
      setAuditReport(data.report as AIAuditReport);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '審稿診斷失敗');
    } finally {
      setAuditing(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
      {/* 1. Contextual Selection Rewrite */}
      <section className="space-y-2.5 pb-4 border-b border-zinc-200/80">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
            <Wand2 className="w-3.5 h-3.5 text-blue-700" />
            <span>選取文字智能改寫</span>
          </div>
          <span className="text-[11px] text-zinc-400 tabular-nums">
            {selectedText ? `已選 ${selectedText.length} 字` : '請先選取內文'}
          </span>
        </div>

        {selectedText ? (
          <div className="p-2.5 bg-white border border-zinc-200 rounded-md text-[11px] text-zinc-600 line-clamp-3 leading-relaxed">
            「{selectedText}」
          </div>
        ) : (
          <div className="p-2.5 bg-zinc-100/80 border border-zinc-200/80 rounded-md text-[11px] text-zinc-500">
            在紙面選取任意段落後，即可一鍵潤飾、校對、轉換語氣或翻譯。
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          {SELECTION_ACTIONS.map((item) => (
            <button
              key={item.action}
              type="button"
              disabled={!selectedText || streaming}
              onClick={() => runAIStream(item.action)}
              className="px-2 py-1.5 bg-white border border-zinc-200 hover:border-blue-400 hover:text-blue-700 rounded text-[11px] font-medium text-zinc-700 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* 2. AI Draft / Continue / Outline Generator */}
      <section className="space-y-2.5 pb-4 border-b border-zinc-200/80">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
          <PenLine className="w-3.5 h-3.5 text-blue-700" />
          <span>AI 撰稿與續寫引擎</span>
        </div>

        <textarea
          rows={3}
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          placeholder="描述您想撰寫的章節主題、論點或格式要求..."
          className="w-full p-2.5 bg-white border border-zinc-200 rounded-md text-xs text-zinc-800 focus:outline-none focus:border-blue-600 resize-none"
        />

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={!customPrompt.trim() || streaming}
            onClick={() => runAIStream('draft')}
            className="px-2 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium transition-colors disabled:opacity-40"
          >
            撰寫段落
          </button>
          <button
            type="button"
            disabled={!customPrompt.trim() || streaming}
            onClick={() => runAIStream('outline')}
            className="px-2 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded text-[11px] font-medium transition-colors disabled:opacity-40"
          >
            生成大綱
          </button>
          <button
            type="button"
            disabled={streaming}
            onClick={() => runAIStream('continue', editor?.getText().slice(-1500) || '')}
            className="px-2 py-1.5 bg-white border border-zinc-300 hover:bg-zinc-100 text-zinc-800 rounded text-[11px] font-medium transition-colors disabled:opacity-40"
          >
            接續下文
          </button>
        </div>
      </section>

      {/* Streaming Output Preview */}
      {(streaming || aiOutput || errorMsg) && (
        <section className="space-y-2.5 pb-4 border-b border-zinc-200/80">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              <span>AI 生成預覽</span>
            </span>
            {streaming && (
              <span className="inline-flex items-center gap-1 text-[11px] text-blue-700">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>生成中...</span>
              </span>
            )}
          </div>

          {errorMsg ? (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-md text-rose-700 text-[11px]">
              {errorMsg}
            </div>
          ) : (
            <>
              <div
                className="p-3 bg-white border border-zinc-200 rounded-md max-h-60 overflow-y-auto text-xs text-zinc-800 leading-relaxed prose prose-sm"
                dangerouslySetInnerHTML={{ __html: aiOutput }}
              />
              {!streaming && aiOutput && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleReplaceSelection}
                    className="flex-1 py-1.5 px-2 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium flex items-center justify-center gap-1"
                  >
                    <Replace className="w-3 h-3" />
                    <span>取代／插入選區</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertAtCursor}
                    className="py-1.5 px-2.5 bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 rounded text-[11px] font-medium"
                  >
                    附加後方
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyOutput}
                    className="p-1.5 bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 rounded"
                    title="複製結果"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* 3. Full Document Editorial Audit */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
            <FileCheck2 className="w-3.5 h-3.5 text-zinc-600" />
            <span>出版總編輯全篇診斷</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRunAudit}
          disabled={auditing}
          className="w-full py-2 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
        >
          {auditing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>正在進行結構與可讀性診斷...</span>
            </>
          ) : (
            <span>執行全篇專業審稿診斷</span>
          )}
        </button>

        {auditReport && (
          <div className="space-y-3 pt-1">
            <div className="p-2.5 bg-white border border-zinc-200 rounded-md space-y-1.5">
              <div className="font-semibold text-zinc-900">總評摘要</div>
              <p className="text-zinc-600 leading-relaxed">{auditReport.summary}</p>
              <div className="pt-1 border-t border-zinc-100 text-[11px] text-zinc-500">
                語氣評估：{auditReport.toneAssessment}
              </div>
              <div className="text-[11px] text-zinc-500">
                結構節奏：{auditReport.structureNotes}
              </div>
            </div>

            {auditReport.suggestions?.map((s, idx) => (
              <div key={idx} className="p-2.5 bg-white border border-zinc-200 rounded-md space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-zinc-800">{s.category}</span>
                  <span
                    className={
                      s.severity === 'high'
                        ? 'text-rose-700 font-medium'
                        : s.severity === 'medium'
                          ? 'text-amber-700 font-medium'
                          : 'text-zinc-500'
                    }
                  >
                    {s.severity === 'high' ? '優先修正' : s.severity === 'medium' ? '建議優化' : '微調參考'}
                  </span>
                </div>
                <p className="text-zinc-600 leading-relaxed">{s.observation}</p>
                <p className="text-blue-700 leading-relaxed">建議：{s.recommendation}</p>
                {s.rewriteExample && (
                  <div className="p-2 bg-zinc-50 border border-zinc-200/70 rounded text-[11px] text-zinc-700">
                    示範：{s.rewriteExample}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
