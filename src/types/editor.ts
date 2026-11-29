export type PaperSizeKey = 'A4' | 'A3' | 'A5' | 'B5' | 'LETTER' | 'LEGAL';

export type PaperOrientation = 'portrait' | 'landscape';

export type PaperTone = 'crisp' | 'warm' | 'ivory';

export interface PageMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PageLayoutSettings {
  paperSize: PaperSizeKey;
  orientation: PaperOrientation;
  margins: PageMarginsMm;
  columns: 1 | 2 | 3;
  columnGapMm: number;
  columnRule: boolean;
  defaultFontFamily: string;
  headingFontFamily: string;
  defaultFontSizePt: number;
  lineHeight: number;
  letterSpacingEm: number;
  paragraphSpacingPt: number;
  firstLineIndentEm: number;
  textAlign: 'left' | 'justify' | 'center' | 'right';
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  showMarginGuides: boolean;
  showBaselineGrid: boolean;
  paperTone: PaperTone;
}

export type FontCategory =
  | 'custom'
  | 'cjk-serif'
  | 'cjk-sans'
  | 'cjk-calligraphy'
  | 'western-serif'
  | 'western-sans'
  | 'display'
  | 'monospace';

export interface FontOption {
  id: string;
  name: string;
  label: string;
  cssFamily: string;
  category: FontCategory;
  sample: string;
  isCustom?: boolean;
  format?: string;
}

export interface StoredCustomFont {
  id: string;
  name: string;
  cssFamily: string;
  fileName: string;
  format: string;
  fileSize?: number;
  fontBlob?: Blob;
  dataBase64?: string;
  addedAt: number;
}

export interface CollaboratorUser {
  clientId: string;
  name: string;
  color: string;
  activeSection?: string;
  isTyping?: boolean;
  joinedAt: number;
}

export interface CommentReply {
  id: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: number;
}

export interface DocComment {
  id: string;
  authorName: string;
  authorColor: string;
  quote?: string;
  text: string;
  resolved: boolean;
  createdAt: number;
  replies: CommentReply[];
}

export interface DocSnapshot {
  id: string;
  label: string;
  authorName: string;
  createdAt: number;
  title: string;
  content: string;
  layout: PageLayoutSettings;
  wordCount: number;
}

export type DocumentMode = 'document' | 'presentation' | 'spreadsheet';

export type SlideLayoutKind = 'cover' | 'title-body' | 'two-column' | 'quote-kpi' | 'media-split';

export interface SlideItem {
  id: string;
  layout: SlideLayoutKind;
  title: string;
  subtitle: string;
  body: string;
  rightBody: string;
  kpiValue?: string;
  kpiLabel?: string;
  imageUrl?: string;
  notes: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  titleSizePt?: number;
  bodySizePt?: number;
  align?: 'left' | 'center' | 'right';
}

export interface PresentationData {
  aspectRatio: '16:9' | '4:3' | '16:10';
  themeId: 'editorial-light' | 'obsidian-dark' | 'slate-navy' | 'warm-ivory';
  slides: SlideItem[];
}

export type CellNumberFormat = 'general' | 'number' | 'currency-twd' | 'currency-usd' | 'percent' | 'decimal2';

export interface SpreadsheetCellStyle {
  fontFamily?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  bgColor?: string;
  align?: 'left' | 'center' | 'right';
  numberFormat?: CellNumberFormat;
}

export interface SpreadsheetCell {
  raw: string;
  imageUrl?: string;
  style?: SpreadsheetCellStyle;
}

export interface SpreadsheetData {
  rows: number;
  cols: number;
  colWidths: Record<number, number>;
  freezeHeader: boolean;
  cells: Record<string, SpreadsheetCell>;
  defaultFontFamily: string;
  defaultFontSizePt: number;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  role: 'member' | 'admin';
  createdAt: number;
}

export interface PrintSettings {
  paperSize: PaperSizeKey;
  orientation: PaperOrientation;
  marginsPreset: 'normal' | 'narrow' | 'wide';
  showHeaderFooter: boolean;
  presentationLayout: 'full' | 'handout';
  includeSpeakerNotes: boolean;
  sheetShowGridlines: boolean;
  sheetShowHeaders: boolean;
  scalePercent: number;
}

export interface DocumentState {
  id: string;
  docType: DocumentMode;
  title: string;
  content: string;
  layout: PageLayoutSettings;
  presentationData?: PresentationData;
  spreadsheetData?: SpreadsheetData;
  comments: DocComment[];
  versions: DocSnapshot[];
  revision: number;
  updatedAt: number;
  ownerId?: string | null;
  ownerName?: string | null;
  visibility?: 'workspace' | 'private';
  starred?: boolean;
  fileSource?: string;
}

export interface DocumentListItem {
  id: string;
  docType: DocumentMode;
  title: string;
  updatedAt: number;
  activeUsers: number;
  revision: number;
  ownerId?: string | null;
  ownerName?: string | null;
  visibility?: 'workspace' | 'private';
  starred?: boolean;
  fileSource?: string;
}

export interface OutlineHeading {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  pos: number;
}

export type AITaskAction =
  | 'polish'
  | 'tone_academic'
  | 'tone_executive'
  | 'tone_literary'
  | 'tone_concise'
  | 'expand'
  | 'summarize'
  | 'proofread'
  | 'translate_en'
  | 'translate_ja'
  | 'translate_zh'
  | 'continue'
  | 'draft'
  | 'outline';

export interface AIAuditSuggestion {
  category: string;
  severity: 'high' | 'medium' | 'low';
  observation: string;
  recommendation: string;
  rewriteExample?: string;
}

export interface AIAuditReport {
  summary: string;
  toneAssessment: string;
  structureNotes: string;
  suggestions: AIAuditSuggestion[];
}
