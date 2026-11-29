import { PageLayoutSettings } from '../types/editor';

export const DEFAULT_LAYOUT: PageLayoutSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  margins: { top: 24, right: 24, bottom: 24, left: 24 },
  columns: 1,
  columnGapMm: 8,
  columnRule: false,
  defaultFontFamily: '"Noto Serif TC", "Songti TC", serif',
  headingFontFamily: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
  defaultFontSizePt: 11.5,
  lineHeight: 1.75,
  letterSpacingEm: 0.02,
  paragraphSpacingPt: 10,
  firstLineIndentEm: 0,
  textAlign: 'left',
  headerText: '墨稿 Scripta · 專業出版手稿',
  footerText: '機密編輯稿件 · 僅供內部審閱與排印',
  showPageNumbers: true,
  showMarginGuides: true,
  showBaselineGrid: false,
  paperTone: 'crisp',
};

export interface DocumentTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  title: string;
  layout: PageLayoutSettings;
  content: string;
}

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'editorial-showcase',
    name: '當代編輯特輯與出版手稿',
    subtitle: '首字下沉、引言區塊、精密數據表格與雙語襯線排版',
    category: '出版刊物',
    title: '當代數位出版的排版美學與 AI 協作架構',
    layout: {
      ...DEFAULT_LAYOUT,
      paperSize: 'A4',
      margins: { top: 26, right: 25, bottom: 26, left: 25 },
      defaultFontFamily: '"Noto Serif TC", "Source Serif 4", serif',
      headingFontFamily: '"Noto Sans TC", "Outfit", sans-serif',
      defaultFontSizePt: 11,
      lineHeight: 1.8,
      letterSpacingEm: 0.02,
      paragraphSpacingPt: 10,
      headerText: 'SCRIPTA EDITORIAL MONOGRAPH · 2026',
      footerText: '墨稿出版實驗室 · 版面排印示範文本',
    },
    content: `
      <h1>當代數位出版的排版美學與 AI 協作架構</h1>
      <p data-drop-cap="true">在資訊高速流動的年代，真正能夠穿越時間並被反覆閱讀的文字，往往具備兩項特質：精準的思想結構，以及經過嚴格計算的版面呼吸感。傳統文書工具往往受限於繁瑣的樣式設定與封閉的檔案格式，使創作者在「撰寫內容」與「視覺編排」之間疲於奔命。</p>
      <p>透過結合即時多人協作、自訂字型引擎與脈絡感知的 AI 編輯助手，每一份從草稿誕生的文件，都能夠在瀏覽器中直接完成達到印刷廠出版水準的精密排印。</p>
      <blockquote>「好的版面設計應如透明的水晶高腳杯，讓讀者毫無阻礙地品味文字本身的醇厚滋味，而非喧賓奪主。」—— Beatrice Warde</blockquote>
      <h2>一、微排版參數與中文混排規範</h2>
      <p>繁體中文與西文混排時，建議將行高維持在 <strong>1.65 至 1.85</strong> 倍之間，並給予 <code>0.02em</code> 的微字距調整，能有效消除方塊漢字在長篇閱讀時的視覺擁擠感。右側「版面編排」面板提供即時的毫米級邊界、多欄切換、首行兩字元縮排與首字下沉控制。</p>
      <div data-callout="true" data-callout-tone="info"><p><strong>排版提示：</strong>您可以點擊右上角「版面編排」上傳自己的 <code>.ttf</code>、<code>.otf</code> 或 <code>.woff2</code> 商業授權字型，或切換至雙欄雜誌模式檢視即時排印效果。</p></div>
      <h2>二、出版規格對照表</h2>
      <table>
        <thead>
          <tr>
            <th>出版類型</th>
            <th>建議紙張規格</th>
            <th>邊界設定 (mm)</th>
            <th>內文字體與級數</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>企業年度報告</td>
            <td>A4 直向單欄</td>
            <td>上下 24 / 左右 24</td>
            <td>思源黑體 · 10.5 pt</td>
          </tr>
          <tr>
            <td>人文長篇書籍</td>
            <td>A5 或 B5 裝訂</td>
            <td>內側 26 / 外側 20</td>
            <td>思源宋體 · 11 pt</td>
          </tr>
          <tr>
            <td>期刊專題雜誌</td>
            <td>A4 雙欄或三欄</td>
            <td>上下 20 / 左右 18</td>
            <td>築紫明朝 · 10 pt</td>
          </tr>
        </tbody>
      </table>
      <h2>三、立即體驗即時協作與 AI 潤飾</h2>
      <p>試著反白選取上方任意一段文字，即可呼出懸浮式格式與 AI 工具列，進行學術語氣轉換、英文翻譯或擴寫深化；同時您也可複製頁面連結給團隊夥伴，體驗真正的跨分頁即時同步編修。</p>
    `,
  },
  {
    id: 'magazine-multicolumn',
    name: '雙欄期刊雜誌專題',
    subtitle: '雙欄網格、欄間分隔線、適合專訪與深度評論',
    category: '期刊雜誌',
    title: '建築與光影：城市空間的靜謐變奏曲',
    layout: {
      ...DEFAULT_LAYOUT,
      paperSize: 'A4',
      columns: 2,
      columnGapMm: 9,
      columnRule: true,
      margins: { top: 20, right: 18, bottom: 22, left: 18 },
      defaultFontFamily: '"Shippori Mincho", "Noto Serif TC", serif',
      headingFontFamily: '"Playfair Display", "Noto Serif TC", serif',
      defaultFontSizePt: 10,
      lineHeight: 1.72,
      letterSpacingEm: 0.015,
      paragraphSpacingPt: 8,
      headerText: 'ARCHITECTURAL QUARTERLY · ISSUE 14',
      footerText: '專題企劃 · 雙欄雜誌編排範本',
    },
    content: `
      <h1>建築與光影：城市空間的靜謐變奏曲</h1>
      <p data-drop-cap="true">清晨七點半，陽光以二十七度的斜角穿透清水模廊道的格柵，在地面投影出細碎而規律的幾何陰影。這座位於城郊邊緣的藝術圖書館，並不急於以誇張的量體向街道宣告自身存在，而是選擇以材質的肌理與自然光線的位移，重新定義人與空間的對話節奏。</p>
      <h2>空間的留白哲學</h2>
      <p>設計師在規劃初期便決定將百分之四十的室內面積保留為非功能性動線。當訪客穿過低矮的玄關，視線會瞬間被挑高十二公尺的中庭所釋放，這種戲劇性的尺度對比，正是古典東方園林「欲揚先抑」手法的當代轉譯。</p>
      <blockquote>「我們並非在建造牆壁，而是在雕刻光線得以停留的容器。」</blockquote>
      <h2>材質的永續對話</h2>
      <p>外牆採用當地回收再生骨材混合的透水混凝土，經過五年風雨洗禮後，牆面自然生成的苔痕與水漬反而成為建築外觀有機演化的一部分。室內桌椅則全數選用台灣疏伐柳杉木，散發出溫潤的木質香氣。</p>
      <ul>
        <li>自然採光覆蓋率達日間使用時數的 84%</li>
        <li>雨水回收系統供應全館景觀植栽灌溉</li>
        <li>模組化層架支援未來三十年的空間彈性重組</li>
      </ul>
    `,
  },
  {
    id: 'executive-report',
    name: '企業年度策略報告書',
    subtitle: '俐落黑體結構、KPI 數據表格與專業頁首頁尾',
    category: '商務簡報',
    title: '2026 年度產品研發與全球市場拓展策略報告',
    layout: {
      ...DEFAULT_LAYOUT,
      paperSize: 'A4',
      margins: { top: 22, right: 22, bottom: 22, left: 22 },
      defaultFontFamily: '"Noto Sans TC", "Plus Jakarta Sans", sans-serif',
      headingFontFamily: '"Noto Sans TC", "Outfit", sans-serif',
      defaultFontSizePt: 10.5,
      lineHeight: 1.68,
      letterSpacingEm: 0.01,
      paragraphSpacingPt: 9,
      headerText: 'CONFIDENTIAL · FY2026 STRATEGIC REPORT',
      footerText: '策略規劃處製發 · 董事會審閱版本',
    },
    content: `
      <h1>2026 年度產品研發與全球市場拓展策略報告</h1>
      <p>本報告綜整過去四個季度的營運數據、技術研發里程碑與亞太及歐洲市場之客戶留存分析，旨在為 2027 財年的資本配置與組織擴編提供可執行的決策依據。</p>
      <div data-callout="true" data-callout-tone="info"><p><strong>執行摘要：</strong>核心雲端協作平台年經常性收入 (ARR) 較去年同期成長 <strong>48.6%</strong>，企業級客戶淨留存率 (NDR) 攀升至 <strong>124%</strong>。</p></div>
      <h2>一、關鍵營運指標回顧</h2>
      <table>
        <thead>
          <tr>
            <th>指標項目</th>
            <th>2025 實際表現</th>
            <th>2026 年度成果</th>
            <th>年增率 (YoY)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>年度經常性收入 (ARR)</td>
            <td>USD 14.2M</td>
            <td>USD 21.1M</td>
            <td>+48.6%</td>
          </tr>
          <tr>
            <td>企業客戶數 (Seats &gt; 100)</td>
            <td>185 家</td>
            <td>294 家</td>
            <td>+58.9%</td>
          </tr>
          <tr>
            <td>平均毛利率</td>
            <td>76.4%</td>
            <td>81.2%</td>
            <td>+4.8 pts</td>
          </tr>
        </tbody>
      </table>
      <h2>二、下一年度三大戰略支柱</h2>
      <ol>
        <li><strong>深化多語系 AI 工作流：</strong>針對繁體中文、日文與歐洲語系企業文件，推出合規級本地化知識庫檢索與自動稽核模組。</li>
        <li><strong>通路夥伴生態系擴建：</strong>於東京、法蘭克福與新加坡設立區域技術支援中心，縮短大型專案導入週期至 14 個工作天內。</li>
        <li><strong>資安與法遵認證升級：</strong>完成 ISO 27701 隱私資訊管理系統驗證，全面滿足跨國金融與醫療機構之上雲規範。</li>
      </ol>
    `,
  },
  {
    id: 'academic-paper',
    name: '學術研究論文規範格式',
    subtitle: '嚴謹襯線、首行縮排、數學上下標與參考文獻結構',
    category: '學術研究',
    title: '分散式即時協作編輯系統中衝突解決演算法之效能評估',
    layout: {
      ...DEFAULT_LAYOUT,
      paperSize: 'A4',
      margins: { top: 25, right: 25, bottom: 25, left: 25 },
      defaultFontFamily: '"Noto Serif TC", "EB Garamond", serif',
      headingFontFamily: '"Noto Serif TC", "EB Garamond", serif',
      defaultFontSizePt: 11,
      lineHeight: 1.85,
      letterSpacingEm: 0.015,
      paragraphSpacingPt: 6,
      firstLineIndentEm: 2,
      textAlign: 'justify',
      headerText: 'Journal of Collaborative Computing · Vol. 18',
      footerText: '學術論文排版範本 · 雙盲審查稿件',
    },
    content: `
      <h1>分散式即時協作編輯系統中衝突解決演算法之效能評估</h1>
      <p><strong>摘要：</strong>隨著雲端原生文書協作平台成為跨國團隊的基礎設施，如何在高延遲與網路分割的環境下維持文件狀態最終一致性，成為分散式系統領域的核心議題。本研究針對操作轉換 (Operational Transformation, OT) 與無衝突複製資料型別 (CRDT) 進行實證基準測試，評估兩者在萬字級富文本文件中的記憶體開銷與同步延遲表現。</p>
      <h2>1. 緒論與研究動機</h2>
      <p>當多位編輯者同時對同一段落進行結構化修改（例如合併表格儲存格或調整巢狀清單層級）時，傳統基於純文字字元偏移量的同步模型往往會產生狀態分歧。若系統未能保證強最終一致性 (Strong Eventual Consistency)，將導致協作者畫面出現不可逆的版面錯亂。</p>
      <h2>2. 實驗設計與系統模型</h2>
      <p>我們建構了一個模擬 50 名並發使用者的分散式測試床，網路往返延遲設定為 <code>RTT = 120ms ± 40ms</code>，封包遺失率設定為 2%。每筆編輯操作以向量時鐘標記因果順序，並記錄伺服器端匯流排的吞吐量指標 T<sub>sync</sub> 與客戶端渲染耗時。</p>
      <h2>3. 結論與未來展望</h2>
      <p>實驗結果顯示，混合式區塊鎖定搭配伺服器權威狀態機的架構，在百人規模以下的即時編輯場景中，能以低於 OT 演算法 38% 的實作複雜度達成穩定一致的協作體驗。</p>
    `,
  },
  {
    id: 'blank-clean',
    name: '空白專業出版文稿',
    subtitle: '純淨 A4 版面配置，自由從零開始創作',
    category: '基礎空白',
    title: '未命名文件',
    layout: {
      ...DEFAULT_LAYOUT,
    },
    content: `
      <h1>未命名文件</h1>
      <p>開始撰寫您的內容，或使用右上角「AI 寫作」助手從大綱自動生成初稿。</p>
    `,
  },
];
