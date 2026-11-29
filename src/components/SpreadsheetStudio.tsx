import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  Bold,
  FileUp,
  FunctionSquare,
  ImagePlus,
  Italic,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Underline,
  Upload,
  X,
} from 'lucide-react';
import {
  colIndexToLetter,
  evaluateCellValue,
  formatCellDisplay,
  makeCellKey,
} from '../utils/formulaEngine';
import {
  CellNumberFormat,
  FontOption,
  SpreadsheetCellStyle,
  SpreadsheetData,
} from '../types/editor';

interface SpreadsheetStudioProps {
  data: SpreadsheetData;
  onChange: (next: SpreadsheetData) => void;
  fonts: FontOption[];
  onUploadFontFile: (file: File) => Promise<void>;
}

const CELL_BG_SWATCHES = ['', '#F4F4F5', '#EFF6FF', '#ECFDF5', '#FEF3C7', '#FFE4E6', '#18181B'];
const CELL_TEXT_SWATCHES = ['#18181B', '#1D4ED8', '#15803D', '#B45309', '#BE123C', '#FFFFFF'];

export const SpreadsheetStudio: React.FC<SpreadsheetStudioProps> = ({
  data,
  onChange,
  fonts,
  onUploadFontFile,
}) => {
  const [anchor, setAnchor] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [extent, setExtent] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [isSelecting, setIsSelecting] = useState(false);

  const [chartOpen, setChartOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInsight, setAiInsight] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);

  const fontUploadRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const cellImageInputRef = useRef<HTMLInputElement>(null);

  const activeKey = makeCellKey(anchor.row, anchor.col);
  const activeCell = data.cells[activeKey] || { raw: '' };

  const selBounds = useMemo(() => {
    return {
      rMin: Math.min(anchor.row, extent.row),
      rMax: Math.max(anchor.row, extent.row),
      cMin: Math.min(anchor.col, extent.col),
      cMax: Math.max(anchor.col, extent.col),
    };
  }, [anchor, extent]);

  const evaluatedCache = useMemo(() => {
    const map: Record<string, string | number> = {};
    for (let r = 0; r < data.rows; r++) {
      for (let c = 0; c < data.cols; c++) {
        const k = makeCellKey(r, c);
        if (data.cells[k]?.raw !== undefined && data.cells[k]?.raw !== '') {
          map[k] = evaluateCellValue(k, data.cells);
        }
      }
    }
    return map;
  }, [data.cells, data.rows, data.cols]);

  // Live selection statistics
  const selectionStats = useMemo(() => {
    const nums: number[] = [];
    let nonEmpty = 0;
    for (let r = selBounds.rMin; r <= selBounds.rMax; r++) {
      for (let c = selBounds.cMin; c <= selBounds.cMax; c++) {
        const k = makeCellKey(r, c);
        const val = evaluatedCache[k];
        if (val !== undefined && val !== '') {
          nonEmpty++;
          if (typeof val === 'number' && !Number.isNaN(val)) nums.push(val);
        }
      }
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      count: nonEmpty,
      numCount: nums.length,
      sum,
      avg: nums.length ? sum / nums.length : 0,
      min: nums.length ? Math.min(...nums) : 0,
      max: nums.length ? Math.max(...nums) : 0,
    };
  }, [selBounds, evaluatedCache]);

  const commitCellEdit = (key: string, value: string) => {
    const nextCells = { ...data.cells };
    if (value === '' && !nextCells[key]?.style) {
      delete nextCells[key];
    } else {
      nextCells[key] = { ...nextCells[key], raw: value };
    }
    onChange({ ...data, cells: nextCells });
    setEditingKey(null);
  };

  const applyStyleToSelection = (stylePatch: Partial<SpreadsheetCellStyle>) => {
    const nextCells = { ...data.cells };
    for (let r = selBounds.rMin; r <= selBounds.rMax; r++) {
      for (let c = selBounds.cMin; c <= selBounds.cMax; c++) {
        const k = makeCellKey(r, c);
        const prev = nextCells[k] || { raw: '' };
        nextCells[k] = {
          ...prev,
          style: { ...prev.style, ...stylePatch },
        };
      }
    }
    onChange({ ...data, cells: nextCells });
  };

  const handleSortColumn = (asc: boolean) => {
    const col = anchor.col;
    const startRow = data.freezeHeader ? 1 : 0;
    const rowData: Array<{ sortVal: string | number; rowCells: Record<number, typeof data.cells[string]> }> = [];

    let lastNonEmptyRow = startRow - 1;
    for (let r = startRow; r < data.rows; r++) {
      let hasAny = false;
      const rowCells: Record<number, typeof data.cells[string]> = {};
      for (let c = 0; c < data.cols; c++) {
        const k = makeCellKey(r, c);
        if (data.cells[k] && data.cells[k].raw !== '') {
          hasAny = true;
          rowCells[c] = data.cells[k];
        } else if (data.cells[k]?.style) {
          rowCells[c] = data.cells[k];
        }
      }
      if (hasAny) {
        lastNonEmptyRow = r;
        const val = evaluatedCache[makeCellKey(r, col)] ?? '';
        rowData.push({ sortVal: val, rowCells });
      }
    }

    if (rowData.length <= 1) return;
    rowData.sort((a, b) => {
      const aNum = Number(a.sortVal);
      const bNum = Number(b.sortVal);
      let cmp = 0;
      if (a.sortVal !== '' && b.sortVal !== '' && !Number.isNaN(aNum) && !Number.isNaN(bNum)) {
        cmp = aNum - bNum;
      } else {
        cmp = String(a.sortVal).localeCompare(String(b.sortVal), 'zh-Hant');
      }
      return asc ? cmp : -cmp;
    });

    const nextCells = { ...data.cells };
    for (let idx = 0; idx < rowData.length; idx++) {
      const targetRow = startRow + idx;
      for (let c = 0; c < data.cols; c++) {
        const k = makeCellKey(targetRow, c);
        if (rowData[idx].rowCells[c]) nextCells[k] = rowData[idx].rowCells[c];
        else delete nextCells[k];
      }
    }
    // Clear trailing rows up to lastNonEmptyRow if needed
    for (let r = startRow + rowData.length; r <= lastNonEmptyRow; r++) {
      for (let c = 0; c < data.cols; c++) delete nextCells[makeCellKey(r, c)];
    }
    onChange({ ...data, cells: nextCells });
  };

  const handleImportCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
      const nextCells: typeof data.cells = {};
      let maxCols = data.cols;
      lines.forEach((line, r) => {
        const cols = line.split(',').map((s) => s.replace(/^"|"$/g, '').replace(/""/g, '"'));
        maxCols = Math.max(maxCols, cols.length);
        cols.forEach((val, c) => {
          if (val !== '') {
            nextCells[makeCellKey(r, c)] = {
              raw: val,
              style: r === 0 ? { bold: true, bgColor: '#F4F4F5' } : undefined,
            };
          }
        });
      });
      onChange({
        ...data,
        rows: Math.max(data.rows, lines.length + 5),
        cols: maxCols,
        cells: nextCells,
      });
    };
    reader.readAsText(file, 'utf-8');
  };

  const buildSheetContextString = () => {
    const lines: string[] = [];
    for (let r = 0; r < Math.min(data.rows, 20); r++) {
      const rowVals: string[] = [];
      let hasData = false;
      for (let c = 0; c < Math.min(data.cols, 12); c++) {
        const k = makeCellKey(r, c);
        const v = evaluatedCache[k] ?? '';
        if (v !== '') hasData = true;
        rowVals.push(`${k}:${v}`);
      }
      if (hasData) lines.push(rowVals.join(' | '));
    }
    return lines.join('\n');
  };

  const handleAIRun = async (mode: 'nl_to_formula' | 'sheet_insights' | 'generate_sheet_rows') => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/suite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          prompt: aiPrompt,
          context: buildSheetContextString(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI 分析失敗');

      if (mode === 'nl_to_formula' && json.formula) {
        commitCellEdit(activeKey, json.formula);
      } else if (mode === 'sheet_insights' && json.insights) {
        setAiInsight(json.insights);
      } else if (mode === 'generate_sheet_rows' && Array.isArray(json.rows)) {
        const nextCells = { ...data.cells };
        (json.rows as string[][]).forEach((rowArr, r) => {
          rowArr.forEach((val, c) => {
            nextCells[makeCellKey(r, c)] = {
              raw: String(val ?? ''),
              style: r === 0 ? { bold: true, bgColor: '#18181B', color: '#FFFFFF' } : undefined,
            };
          });
        });
        onChange({
          ...data,
          rows: Math.max(data.rows, json.rows.length + 5),
          cells: nextCells,
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 執行失敗');
    } finally {
      setAiLoading(false);
    }
  };

  // Extract chart bars from active sheet rows (Column A label + active or numeric column)
  const chartBars = useMemo(() => {
    const startRow = data.freezeHeader ? 1 : 0;
    const targetCol = anchor.col === 0 ? 1 : anchor.col;
    const bars: Array<{ label: string; value: number }> = [];
    for (let r = startRow; r < data.rows; r++) {
      const label = String(evaluatedCache[makeCellKey(r, 0)] ?? '').trim();
      const rawNum = evaluatedCache[makeCellKey(r, targetCol)];
      if (label && typeof rawNum === 'number' && !Number.isNaN(rawNum)) {
        bars.push({ label, value: rawNum });
      }
    }
    return { colLetter: colIndexToLetter(targetCol), colTitle: String(evaluatedCache[makeCellKey(0, targetCol)] || colIndexToLetter(targetCol)), bars };
  }, [data.rows, data.freezeHeader, anchor.col, evaluatedCache]);

  const maxChartVal = Math.max(1, ...chartBars.bars.map((b) => Math.abs(b.value)));

  const insertCellImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const nextCells = { ...data.cells };
        const prev = nextCells[activeKey] || { raw: '' };
        nextCells[activeKey] = { ...prev, imageUrl: reader.result };
        onChange({ ...data, cells: nextCells });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F3F2EE] print:hidden"
      onMouseUp={() => setIsSelecting(false)}
      onPaste={(e) => {
        if (editingKey) return;
        const files = e.clipboardData?.files;
        if (files && files.length > 0) {
          const imgFile = Array.from(files).find((f) => f.type.startsWith('image/'));
          if (imgFile) {
            e.preventDefault();
            insertCellImageFile(imgFile);
          }
        }
      }}
    >
      <input
        ref={fontUploadRef}
        type="file"
        multiple
        accept=".ttf,.otf,.woff,.woff2,.ttc"
        className="hidden"
        onChange={async (e) => {
          const files = e.target.files;
          if (!files) return;
          for (const f of Array.from(files)) {
            await onUploadFontFile(f);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportCsv(f);
          e.target.value = '';
        }}
      />
      <input
        ref={cellImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) insertCellImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Spreadsheet Toolbar */}
      <div className="no-print bg-[#FAF9F6] border-b border-zinc-200 px-3 py-1.5 flex items-center gap-1.5 flex-wrap text-xs shrink-0">
        {/* Font Picker (all 72+ built-in + uploaded custom fonts) */}
        <select
          aria-label="儲存格字型"
          value={activeCell.style?.fontFamily || data.defaultFontFamily}
          onChange={(e) => applyStyleToSelection({ fontFamily: e.target.value })}
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800 max-w-[165px]"
        >
          {fonts.map((f) => (
            <option key={`sc-${f.id}`} value={f.cssFamily}>
              {f.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => fontUploadRef.current?.click()}
          className="px-2 h-7 bg-white border border-zinc-200 hover:border-blue-500 rounded text-[11px] font-medium text-blue-700 inline-flex items-center gap-1"
          title="上傳自訂字型"
        >
          <Upload className="w-3 h-3" />
          <span>字型</span>
        </button>

        <select
          aria-label="字體大小"
          value={activeCell.style?.fontSizePt || data.defaultFontSizePt}
          onChange={(e) => applyStyleToSelection({ fontSizePt: Number(e.target.value) })}
          className="h-7 px-1.5 bg-white border border-zinc-200 rounded text-xs tabular-nums"
        >
          {[9, 10, 11, 12, 13, 14, 16, 18, 22].map((sz) => (
            <option key={sz} value={sz}>
              {sz} pt
            </option>
          ))}
        </select>

        <div className="flex items-center gap-0.5 px-1.5 border-x border-zinc-200">
          <button
            type="button"
            onClick={() => applyStyleToSelection({ bold: !activeCell.style?.bold })}
            className={`p-1.5 rounded ${activeCell.style?.bold ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/70'}`}
            title="粗體"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyStyleToSelection({ italic: !activeCell.style?.italic })}
            className={`p-1.5 rounded ${activeCell.style?.italic ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/70'}`}
            title="斜體"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyStyleToSelection({ underline: !activeCell.style?.underline })}
            className={`p-1.5 rounded ${activeCell.style?.underline ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/70'}`}
            title="底線"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Alignment */}
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-zinc-200">
          <button
            type="button"
            onClick={() => applyStyleToSelection({ align: 'left' })}
            className={`p-1.5 rounded ${activeCell.style?.align === 'left' ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/70'}`}
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyStyleToSelection({ align: 'center' })}
            className={`p-1.5 rounded ${activeCell.style?.align === 'center' ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/70'}`}
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyStyleToSelection({ align: 'right' })}
            className={`p-1.5 rounded ${activeCell.style?.align === 'right' ? 'bg-blue-50 text-blue-700' : 'text-zinc-600 hover:bg-zinc-200/70'}`}
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Cell Background & Text Colors */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-zinc-200">
          <span className="text-[10px] text-zinc-400">底色</span>
          {CELL_BG_SWATCHES.map((bg) => (
            <button
              key={bg || 'none'}
              type="button"
              onClick={() => applyStyleToSelection({ bgColor: bg })}
              title={bg || '清除底色'}
              className="w-4 h-4 rounded-xs border border-zinc-300"
              style={{ backgroundColor: bg || '#FFFFFF' }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1 pr-1.5 border-r border-zinc-200">
          <span className="text-[10px] text-zinc-400">字色</span>
          {CELL_TEXT_SWATCHES.map((fg) => (
            <button
              key={fg}
              type="button"
              onClick={() => applyStyleToSelection({ color: fg })}
              className="w-4 h-4 rounded-full border border-zinc-300"
              style={{ backgroundColor: fg }}
            />
          ))}
        </div>

        {/* Number Format */}
        <select
          aria-label="數值格式"
          value={activeCell.style?.numberFormat || 'general'}
          onChange={(e) =>
            applyStyleToSelection({ numberFormat: e.target.value as CellNumberFormat })
          }
          className="h-7 px-2 bg-white border border-zinc-200 rounded text-xs text-zinc-800"
        >
          <option value="general">格式：一般</option>
          <option value="number">千分位 #,##0</option>
          <option value="currency-twd">新台幣 NT$</option>
          <option value="currency-usd">美金 $0.00</option>
          <option value="percent">百分比 %</option>
          <option value="decimal2">小數兩位 0.00</option>
        </select>

        {/* Sort & Structure */}
        <button
          type="button"
          onClick={() => handleSortColumn(true)}
          title="依目前欄位升冪排序"
          className="p-1.5 rounded text-zinc-600 hover:bg-zinc-200/70"
        >
          <ArrowDownAZ className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => handleSortColumn(false)}
          title="依目前欄位降冪排序"
          className="p-1.5 rounded text-zinc-600 hover:bg-zinc-200/70"
        >
          <ArrowUpZA className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...data, rows: data.rows + 5 })}
          className="px-2 h-7 bg-white border border-zinc-200 hover:bg-zinc-100 rounded text-[11px] inline-flex items-center gap-1"
        >
          <Plus className="w-3 h-3" />
          <span>+5 列</span>
        </button>

        <button
          type="button"
          onClick={() => csvInputRef.current?.click()}
          className="px-2 h-7 bg-white border border-zinc-200 hover:bg-zinc-100 rounded text-[11px] inline-flex items-center gap-1"
        >
          <FileUp className="w-3.5 h-3.5" />
          <span>匯入 CSV</span>
        </button>

        <button
          type="button"
          onClick={() => cellImageInputRef.current?.click()}
          title="於選取儲存格插入圖片（亦支援點選儲存格直接 Ctrl+V 貼上圖片）"
          className="px-2 h-7 bg-white border border-zinc-200 hover:bg-zinc-100 rounded text-[11px] inline-flex items-center gap-1"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>儲存格插圖</span>
        </button>

        {activeCell.imageUrl && (
          <button
            type="button"
            onClick={() => {
              const nextCells = { ...data.cells };
              nextCells[activeKey] = { ...activeCell, imageUrl: undefined };
              onChange({ ...data, cells: nextCells });
            }}
            className="px-2 h-7 bg-rose-50 border border-rose-200 text-rose-700 rounded text-[11px]"
          >
            移除圖片
          </button>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setChartOpen((v) => !v)}
            className={`px-2.5 h-7 rounded border font-medium inline-flex items-center gap-1 ${
              chartOpen ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>視覺圖表</span>
          </button>

          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            className={`px-2.5 h-7 rounded border font-medium inline-flex items-center gap-1 ${
              aiOpen
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI 公式與洞察</span>
          </button>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="no-print bg-white border-b border-zinc-200 px-3 py-1.5 flex items-center gap-2 text-xs shrink-0">
        <div className="px-2.5 py-1 bg-zinc-100 border border-zinc-200 rounded font-mono font-semibold text-zinc-800 min-w-[54px] text-center tabular-nums">
          {activeKey}
        </div>
        <FunctionSquare className="w-4 h-4 text-zinc-400 shrink-0" />
        <input
          type="text"
          value={editingKey === activeKey ? editDraft : activeCell.raw}
          onChange={(e) => {
            if (editingKey !== activeKey) setEditingKey(activeKey);
            setEditDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitCellEdit(activeKey, editingKey === activeKey ? editDraft : activeCell.raw);
              setAnchor((prev) => ({ ...prev, row: Math.min(data.rows - 1, prev.row + 1) }));
              setExtent((prev) => ({ ...prev, row: Math.min(data.rows - 1, prev.row + 1) }));
            }
          }}
          onBlur={() => {
            if (editingKey === activeKey) {
              commitCellEdit(activeKey, editDraft);
            }
          }}
          placeholder="輸入數值、文字或公式（例：=SUM(B2:B5)、=AVERAGE(B2:E2)、=IF(F2>1000,&quot;達標&quot;,&quot;未達標&quot;)）"
          className="flex-1 h-7 px-2 bg-zinc-50 border border-zinc-200 rounded font-mono text-xs text-zinc-900 focus:outline-none focus:bg-white focus:border-blue-600"
        />
        <div className="hidden md:flex items-center gap-1 shrink-0">
          {['=SUM()', '=AVERAGE()', '=IF(,,)'].map((fn) => (
            <button
              key={fn}
              type="button"
              onClick={() => {
                setEditingKey(activeKey);
                setEditDraft(fn);
              }}
              className="px-2 py-1 bg-zinc-100 hover:bg-zinc-200 rounded font-mono text-[10px] text-zinc-700"
            >
              {fn}
            </button>
          ))}
        </div>
      </div>

      {/* Optional AI Drawer / Quick Chart Drawer */}
      {(aiOpen || chartOpen) && (
        <div className="no-print bg-[#FAF9F6] border-b border-zinc-200 px-4 py-3 grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0">
          {aiOpen && (
            <div className="bg-white border border-zinc-200 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-900">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                  <span>AI 試算表公式與數據分析師</span>
                </span>
                <button type="button" onClick={() => setAiOpen(false)} className="text-zinc-400 hover:text-zinc-700">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="輸入需求：例「計算 B2 到 E2 總和」或「生成 2026 行銷預算表」"
                  className="flex-1 h-8 px-2.5 border border-zinc-200 rounded text-xs focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  disabled={aiLoading || !aiPrompt.trim()}
                  onClick={() => handleAIRun('nl_to_formula')}
                  className="px-2.5 h-8 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium disabled:opacity-40 whitespace-nowrap"
                >
                  轉為公式寫入 {activeKey}
                </button>
                <button
                  type="button"
                  disabled={aiLoading || !aiPrompt.trim()}
                  onClick={() => handleAIRun('generate_sheet_rows')}
                  className="px-2.5 h-8 bg-zinc-900 hover:bg-zinc-800 text-white rounded text-[11px] font-medium disabled:opacity-40 whitespace-nowrap"
                >
                  生成表格
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleAIRun('sheet_insights')}
                  className="px-2.5 h-8 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded text-[11px] font-medium disabled:opacity-40 whitespace-nowrap"
                >
                  分析數據
                </button>
              </div>
              {aiLoading && (
                <div className="text-xs text-blue-700 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Gemini 正在處理試算表運算...</span>
                </div>
              )}
              {aiError && <div className="text-xs text-rose-600">{aiError}</div>}
              {aiInsight && (
                <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs text-zinc-700 whitespace-pre-line max-h-32 overflow-y-auto">
                  {aiInsight}
                </div>
              )}
            </div>
          )}

          {chartOpen && (
            <div className="bg-white border border-zinc-200 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-900">
                <span>即時數據長條圖（{chartBars.colTitle} · 欄 {chartBars.colLetter}）</span>
                <button type="button" onClick={() => setChartOpen(false)} className="text-zinc-400 hover:text-zinc-700">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {chartBars.bars.length === 0 ? (
                <div className="text-xs text-zinc-400 py-4 text-center">
                  點選任一數值欄位（如 B 欄或 F 欄）即可自動繪製對比長條圖。
                </div>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {chartBars.bars.map((b, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-[11px]">
                      <span className="w-28 truncate text-zinc-600 shrink-0">{b.label}</span>
                      <div className="flex-1 h-4 bg-zinc-100 rounded overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded transition-all"
                          style={{ width: `${Math.max(4, (Math.abs(b.value) / maxChartVal) * 100)}%` }}
                        />
                      </div>
                      <span className="w-24 text-right font-mono tabular-nums text-zinc-800 shrink-0">
                        {b.value.toLocaleString('zh-TW')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-auto bg-white select-none">
        <table className="border-collapse table-fixed text-xs">
          <thead className="sticky top-0 z-20 bg-[#F4F3EF]">
            <tr>
              <th className="w-11 h-7 border border-zinc-300 bg-[#EAE8E1] text-[10px] font-mono text-zinc-500 sticky left-0 z-30" />
              {Array.from({ length: data.cols }).map((_, c) => {
                const width = data.colWidths[c] || 115;
                const isColSelected = c >= selBounds.cMin && c <= selBounds.cMax;
                return (
                  <th
                    key={c}
                    style={{ width: `${width}px`, minWidth: `${width}px` }}
                    onClick={() => {
                      setAnchor({ row: 0, col: c });
                      setExtent({ row: data.rows - 1, col: c });
                    }}
                    className={`h-7 border border-zinc-300 font-mono text-[11px] font-semibold cursor-pointer ${
                      isColSelected ? 'bg-blue-100 text-blue-800' : 'text-zinc-600 hover:bg-zinc-200/70'
                    }`}
                  >
                    {colIndexToLetter(c)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: data.rows }).map((_, r) => {
              const isRowSelected = r >= selBounds.rMin && r <= selBounds.rMax;
              return (
                <tr key={r} className={r === 0 && data.freezeHeader ? 'sticky top-7 z-10' : ''}>
                  <td
                    onClick={() => {
                      setAnchor({ row: r, col: 0 });
                      setExtent({ row: r, col: data.cols - 1 });
                    }}
                    className={`h-7 border border-zinc-300 text-center font-mono text-[10px] tabular-nums sticky left-0 z-10 cursor-pointer ${
                      isRowSelected ? 'bg-blue-100 text-blue-800 font-semibold' : 'bg-[#F4F3EF] text-zinc-500'
                    }`}
                  >
                    {r + 1}
                  </td>
                  {Array.from({ length: data.cols }).map((__, c) => {
                    const key = makeCellKey(r, c);
                    const cell = data.cells[key];
                    const isAnchor = r === anchor.row && c === anchor.col;
                    const inSelection =
                      r >= selBounds.rMin &&
                      r <= selBounds.rMax &&
                      c >= selBounds.cMin &&
                      c <= selBounds.cMax;
                    const isEditing = editingKey === key;

                    const evalVal = evaluatedCache[key] ?? '';
                    const display = formatCellDisplay(evalVal, cell?.style?.numberFormat);

                    return (
                      <td
                        key={key}
                        onMouseDown={(e) => {
                          if (isEditing) return;
                          if (e.shiftKey) {
                            setExtent({ row: r, col: c });
                          } else {
                            setAnchor({ row: r, col: c });
                            setExtent({ row: r, col: c });
                            setIsSelecting(true);
                          }
                        }}
                        onMouseEnter={() => {
                          if (isSelecting) setExtent({ row: r, col: c });
                        }}
                        onDoubleClick={() => {
                          setEditingKey(key);
                          setEditDraft(cell?.raw || '');
                        }}
                        className={`h-7 border border-zinc-200 px-2 py-0.5 truncate relative tabular-nums ${
                          isAnchor
                            ? 'ring-2 ring-inset ring-blue-600 z-10'
                            : inSelection
                              ? 'bg-blue-50/70'
                              : ''
                        }`}
                        style={{
                          fontFamily: cell?.style?.fontFamily || data.defaultFontFamily,
                          fontSize: `${cell?.style?.fontSizePt || data.defaultFontSizePt}pt`,
                          fontWeight: cell?.style?.bold ? 700 : 400,
                          fontStyle: cell?.style?.italic ? 'italic' : 'normal',
                          textDecoration: cell?.style?.underline ? 'underline' : 'none',
                          color: cell?.style?.color || '#18181B',
                          backgroundColor:
                            cell?.style?.bgColor || (inSelection && !isAnchor ? 'rgba(219, 234, 254, 0.45)' : undefined),
                          textAlign:
                            cell?.style?.align || (typeof evalVal === 'number' ? 'right' : 'left'),
                        }}
                      >
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onBlur={() => commitCellEdit(key, editDraft)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                commitCellEdit(key, editDraft);
                                setAnchor({ row: Math.min(data.rows - 1, r + 1), col: c });
                                setExtent({ row: Math.min(data.rows - 1, r + 1), col: c });
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitCellEdit(key, editDraft);
                                setAnchor({ row: r, col: Math.min(data.cols - 1, c + 1) });
                                setExtent({ row: r, col: Math.min(data.cols - 1, c + 1) });
                              } else if (e.key === 'Escape') {
                                setEditingKey(null);
                              }
                            }}
                            className="absolute inset-0 w-full h-full px-1.5 bg-white text-zinc-900 font-mono text-xs focus:outline-none"
                            autoFocus
                          />
                        ) : cell?.imageUrl ? (
                          <div className="flex items-center gap-1.5 h-full overflow-hidden">
                            <img
                              src={cell.imageUrl}
                              alt=""
                              className="h-5 w-8 object-cover rounded-xs shrink-0"
                            />
                            {display && <span className="truncate">{display}</span>}
                          </div>
                        ) : (
                          display
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom Live Selection Summary Bar */}
      <div className="no-print h-7 px-4 bg-[#FAF9F6] border-t border-zinc-200 flex items-center justify-between text-[11px] text-zinc-600 tabular-nums shrink-0">
        <div className="flex items-center gap-3">
          <span>儲存格 {activeKey}</span>
          {activeCell.raw.startsWith('=') && (
            <span className="font-mono text-blue-700 truncate max-w-xs">{activeCell.raw}</span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span>選取計數：{selectionStats.count}</span>
          {selectionStats.numCount > 0 && (
            <>
              <span>總和 SUM：{selectionStats.sum.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}</span>
              <span>平均 AVG：{selectionStats.avg.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}</span>
              <span>最小 MIN：{selectionStats.min.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}</span>
              <span>最大 MAX：{selectionStats.max.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
