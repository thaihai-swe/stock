# 🤖 AGENTS.md — Cẩm Nang Vận Hành Dành Cho AI Agent

Always upate data_catalog.md when you add new data source or new field.
All real-time AI Copilot calls MUST go exclusively through the centralized `server/services/aiCopilotService.js` (`POST /api/ai/copilot`) with OpenRouter fallback chain & 0ms Heuristic fallback; heavy deep-dive AI reports MUST run offline via scheduled GitHub Actions (`scripts/generate_ai_insights.py`).

Tài liệu này là quy chuẩn kỹ thuật và nguyên tắc vận hành cao nhất dành cho các AI Agent (Antigravity, Codex, Pair-Programmer) khi làm việc trên codebase **Stock Portfolio Manager & Enterprise Valuation Engine**. Mọi thay đổi mã nguồn, dữ liệu và quy trình phát triển đều phải tuân thủ nghiêm ngặt các quy tắc dưới đây.

---

## 1. Tổng Quan Dự Án & Kiến Trúc Hệ Thống

Dự án là nền tảng quản trị danh mục đầu tư chứng khoán cá nhân và định giá doanh nghiệp chuyên sâu dành riêng cho **Thị Trường Chứng Khoán Việt Nam (HOSE, HNX, UPCoM)**.

### Mô Hình Hybrid 3 Tầng:
```
┌─────────────────────────────────────────────────────────────┐
│                 1. FRONTEND: SPA (React 18 + Vite)          │
│   Tailwind CSS · Recharts · Lucide Icons · Dark/Light Mode   │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTP / REST API
┌──────────────────────────────▼──────────────────────────────┐
│           2. BACKEND & API (Node.js Express / Vercel)       │
│  server/routes/ · server.js · Turso SQLite Cloud / Local DB │
└──────────────────────────────┬──────────────────────────────┘
                               │ IPC / CLI Execution / JSON
┌──────────────────────────────▼──────────────────────────────┐
│          3. DATA PIPELINE & VALUATION ENGINE (Python 3.11)  │
│  scripts/sync_fundamentals.py · fetch_financial_reports.py  │
│  Multi-source Data: TradingView, Yahoo, HNX, TCBS, VCI      │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Tiêu Chuẩn Môi Trường & Quản Lý Gói (CRITICAL)

### 🐍 Python: BẮT BUỘC DÙNG `uv`, TUYỆT ĐỐI KHÔNG DÙNG `pip`
* **Quy tắc vàng**: **KHÔNG ĐƯỢC** chạy `pip install` hoặc `python3 -m pip install`. Mọi thao tác quản lý gói và môi trường Python phải thông qua **`uv`**.
* **Đường dẫn binary `uv`**: `~/.local/bin/uv` hoặc `uv` (nếu có trong PATH).
* **Môi trường ảo (Virtualenv)**: Đặt tại `.venv/` (sử dụng Python 3.11).
  * Tạo venv: `uv venv .venv --python 3.11`
  * Cài đặt gói: `uv pip install --python .venv/bin/python <package_name>`
  * Chạy script: `.venv/bin/python scripts/<script_name>.py` hoặc `uv run --python .venv/bin/python scripts/<script_name>.py`
* **Thư viện chuẩn của hệ thống**:
  `pandas`, `requests`, `beautifulsoup4`, `yfinance`, `curl_cffi`, `lxml`, `numpy`.

### ⚛️ Node.js & Frontend:
* Quản lý gói: `npm install`, `npm run dev`, `npm test` (chạy toàn bộ 12+ bộ test JS tại `scripts/run_all_js_tests.mjs`).
* **Kiến trúc giao diện chuẩn (`src/MainApp.jsx`, `src/layout/`, `src/features/`, `src/shared/` — đã loại bỏ hoàn toàn V1 cũ)**:
  * Sử dụng `lucide-react` (icon thống nhất), `@tanstack/react-query` (data layer tập trung tại `src/shared/data/`), và thư viện component chuẩn tại `src/shared/ui/` (`Card`, `Metric`, `Badge`, `Tabs`, `EmptyState`).
  * Điều hướng **5 màn hình chính (tối đa 2 tầng)** qua `src/layout/AppShell.jsx`: `Hôm Nay` (`TodayPage`), `Danh Mục` (`PortfolioPage`), `Giao Dịch` (`LedgerPage`), `Nghiên Cứu` (`ResearchPage` + `StockProfilePage` theo nguyên tắc Progressive Disclosure), `Thị Trường` (`MarketPage`) + `Cài Đặt`, hỗ trợ `Cmd/Ctrl + K` Command Palette & Privacy Mode.
  * Quy tắc file: giữ mỗi component mới ≤ 300 dòng, tách logic tính toán ra `src/utils/`.
* **Quy tắc nghiệm thu bắt buộc (Verification Gate)**:
  Mỗi khi sửa đổi bất kỳ component hoặc tiện ích nào trong thư mục `src/`, Agent **bắt buộc phải chạy `npm test && npm run build`** để đảm bảo không có lỗi cú pháp, thiếu biến hoặc gãy logic.

---

## 3. Quy Chuẩn Kiến Trúc & Quản Trị Dữ Liệu 5 Tầng (Data Governance & Storage Tiering)

Hệ thống phân định rạch ròi dữ liệu thành 5 tầng độc lập nhằm bảo đảm tính toàn vẹn, bảo mật và tốc độ truy vấn 0ms:

| Tầng Dữ Liệu | Đối Tượng & Nội Dung | Vị Trí Lưu Trữ | Trạng Thái Git | Chu Kỳ & Bộ Điều Phối |
| :--- | :--- | :--- | :--- | :--- |
| **TẦNG 1: ACID Database** | Sổ lệnh mua/bán FIFO (`buy_orders`, `sell_orders`), cổ tức, watchlist, tài khoản, cấu hình, phân tích sức khỏe danh mục AI (`portfolio_ai_insights`). | `data/stock.db` (Local) / Turso Cloud (Prod) | **GITIGNORED (100%)** *(Tuyệt đối không commit)* | Realtime khi user thao tác. Quản lý backup qua `scripts/db_manager.py`. |
| **TẦNG 2: Ephemeral Cache** | Thị giá khớp lệnh realtime (VPS/TCBS), điểm số VNINDEX/VN30 trong phiên. | RAM Node.js + `data/prices_cache.json` | **GITIGNORED (100%)** *(Tránh git diff bẩn)* | Trong phiên (9:00 - 15:00 T2-T6). Cache TTL 1h (`priceService.js`). |
| **TẦNG 3: Daily EOD Snapshot** | TradingView Scanner 50+ chỉ số, Nhiệt kế VN-Index EOD, Vàng SJC/PNJ/TG, Dầu, Tỷ giá, 60 nến DNSE. | `data/fundamentals_cache.json`, `data/macro_valuation.json`, `data/financials/<MÃ>.json` | **COMMIT VỀ GIT** | **Daily EOD (18:00 T2-T6)**: GitHub Actions `daily-eod-sync.yml` hoặc `scripts/run_pipeline.py --cadence daily`. |
| **TẦNG 4: Weekly Macro & Sector** | 95 Chỉ số TradingEconomics, 10 nhóm ngành GICS, Lịch sử Simply Wall St, Tin tức 30 ngày. | `data/macro_indicators.json`, `data/sector_valuation_cache.json`, `data/market_valuation_history.json` | **COMMIT VỀ GIT** | **Weekly (10:00 Sáng T7)**: GitHub Actions `weekly-macro-sync.yml` hoặc `scripts/run_pipeline.py --cadence weekly`. |
| **TẦNG 5: Quarterly BCTC Repository** | 122+ chỉ tiêu BCTC 8Q & 5Y, 54 Ratios, Extended DuPont, DCF 3 kịch bản, Cổ đông. | `data/financials/<MÃ>.json`, `data/vnindex_valuation_cache/` | **COMMIT VỀ GIT** | **Quarterly (Mùa BCTC)** hoặc **On-demand**: `scripts/run_pipeline.py --cadence quarterly`. |

### Quy Tắc Vận Hành Pipeline Dữ Liệu:
1. **Tuyệt đối không lưu dữ liệu giao dịch người dùng vào file JSON**: Toàn bộ nghiệp vụ lệnh mua/bán phải qua SQLite (`stock.db` / Turso). File `transactions.json` cũ chỉ đóng vai trò seed/backup tại `data/backups/`.
2. **Tuyệt đối không lưu dữ liệu phân tích vĩ mô/BCTC vào SQLite**: Toàn bộ dữ liệu thị trường tuân thủ "Local JSON First" để React đọc trực tiếp 0ms.
3. **Bộ Điều Phối Thống Nhất (`scripts/run_pipeline.py`)**:
   - `python scripts/run_pipeline.py --cadence daily`: Chạy tác vụ EOD (10s).
   - `python scripts/run_pipeline.py --cadence weekly`: Chạy tác vụ vĩ mô & ngành (10s).
   - `python scripts/run_pipeline.py --cadence quarterly`: Chạy toàn bộ BCTC & DCF (25s).
   - `python scripts/run_pipeline.py --cadence all`: Chạy toàn diện hệ thống.
   - `python scripts/db_manager.py status|export|import`: Quản lý sao lưu/phục hồi DB.

### 🤖 Quy Chuẩn Tích Hợp AI (Hybrid Batch + Centralized Copilot):
1. **Báo Cáo AI Chuyên Sâu Nặng (100% Background Batch qua GitHub Actions)**:
   - Toàn bộ phân tích sâu cấp cổ phiếu (`aiDeepDive`), vĩ mô (`macro_valuation.json`) và Stress-Test danh mục (`portfolio_ai_insights`) phải chạy qua Python pipeline (`scripts/generate_ai_insights.py`) theo lịch GitHub Actions (`daily-eod-sync.yml` / `weekly-macro-sync.yml`) để UI đọc 0ms.
2. **AI Copilot Tương Tác Real-Time (Chỉ Qua 1 Cổng Duy Nhất `POST /api/ai/copilot`)**:
   - Mọi tính năng AI on-demand trên UI **bắt buộc** đi qua `server/services/aiCopilotService.js` + component dùng chung `AiCopilotCard.jsx` (tuyệt đối không tự viết `fetch` tới OpenRouter/OpenAI/Gemini rải rác ở các route khác).
   - Bắt buộc có: RAM cache (TTL ≥ 30 phút), chuỗi fallback model OpenRouter (`OPENROUTER_MODEL` → `OPENROUTER_FALLBACK_MODELS` → `deepseek/deepseek-chat` / `google/gemini-2.0-flash-001` / `openai/gpt-4o-mini`), timeout ngắn (≤ 14s cho Vercel Serverless), và tự động fallback về Heuristic 0ms kèm `fallbackHint` minh bạch.
   - Yêu cầu cấu hình `OPENROUTER_API_KEY` (và tùy chọn `OPENROUTER_MODEL`) trên cả Local `.env` lẫn Vercel Environment Variables.

> 📌 **Chi tiết toàn diện về schema, nguồn dữ liệu và ma trận trường thông tin:** Xem tại [`docs/DATA_CATALOG.md`](file:///Users/thaihai-swe/Desktop/stock/docs/DATA_CATALOG.md).
> ⚙️ **Đặc tả luồng kỹ thuật tải dữ liệu nền & điều phối API:** Xem tại [`docs/BACKGROUND_DATA_PIPELINE.md`](file:///Users/thaihai-swe/Desktop/stock/docs/BACKGROUND_DATA_PIPELINE.md).



---

## 4. Quy Chuẩn Giao Diện Người Dùng (UI / UX Architecture)

Khi phát triển hoặc sửa đổi UI, các Agent phải tuân thủ nghiêm ngặt 3 phân định độc lập sau:

### A. Popup Chi Tiết Cổ Phiếu (`StockDetailModal.jsx`) — SỔ CÁI LÃI/LỖ THUẦN TÚY (FIFO P/L LEDGER)
* Khi người dùng nhấp vào một mã cổ phiếu tại Dashboard hoặc Lịch sử giao dịch:
  * **Chỉ hiển thị Sổ Cái Lãi/Lỗ Tinh Gọn theo Chuẩn FIFO**:
    1. **Header Sổ Cái**: Mã CP, Trạng thái vị thế (*Đang nắm giữ* kèm số lượng hoặc *Đã tất toán vị thế*).
    2. **Hero Card**: Tổng P/L tích luỹ toàn thời gian (đã chốt + chưa chốt + cổ tức), ROI %, Tổng vốn mua vào, Số lượt giao dịch & khoảng thời gian.
    3. **3 Trụ Cột**: Realized P/L (Lãi/lỗ đã chốt), Unrealized P/L (Lãi/lỗ tạm tính), Tổng Cổ Tức tiền mặt đã nhận.
    4. **Vị Thế Hiện Tại**: Số lượng nắm giữ, Giá vốn bình quân, Thị giá, Tổng giá trị thị trường, Tỷ suất tạm tính.
    5. **Nhật Ký Sổ Cái Giao Dịch**: Lịch sử chi tiết từng lệnh Mua, Bán (P/L từng lô theo chuẩn FIFO), Cổ tức có bộ lọc tiện lợi.
  * **TUYỆT ĐỐI KHÔNG**: Không hiển thị thông tin mô tả công ty hay Thước đo vị thế 52 tuần (52W Range Slider) tại modal này (để giữ modal nhẹ, tập trung 100% vào sổ cái lệnh và lãi lỗ).
  * Cung cấp nút điều hướng: **`🎯 Sang Tab Định Giá`** để chuyển thẳng người dùng sang tab Định Giá và tự động mở đúng mã đó (nơi có đầy đủ thông tin doanh nghiệp & thước đo 52 tuần).

### B. Tab VN-Index (`MarketDashboard.jsx`) — EQUITIES, VALUATION & SECTOR ROTATION
* **Giao diện tập trung toàn diện cho phân tích thị trường chứng khoán Việt Nam**:
  1. **Chỉ Số Trực Tuyến & Biểu Đồ Kỹ Thuật (DNSE)**: Nến 1D, 1M, 6M, 1Y cho VNINDEX, VN30, VN Diamond, VN Midcap, VN100.
  2. **Nhiệt Kế Định Giá VN-Index 4 Chu Kỳ**: P/E Bands 5 năm, 10 năm, từ 2007 và 25 năm toàn thời gian (Rất rẻ <11.5x đến Rất đắt >18x), P/B, Z-Score, Composite Signal.
  3. **Lịch Sử Định Giá 25 Năm Vietstock**: Biểu đồ chuỗi thời gian P/E, P/S, Market Cap, Doanh thu, Lợi nhuận của toàn thị trường từ 2000 đến nay.
  4. **So Sánh 4 Phân Khúc Vốn Hóa & Phong Cách (Styles)**: Đối chiếu tương quan định giá P/E, P/B, Beta và dòng vốn giữa Blue-chips VN30, Kim Cương VN Diamond (hết room ngoại), Midcap tăng trưởng và VN-Index.
  5. **Bản Đồ Luân Chuyển & Định Giá 10 Nhóm Ngành GICS (Sector Valuation & Rotation)**: Ma trận Thiên thời & Cơ bản (Dual Sweet-Spot Matrix), P/E Heatmap 10 ngành và Vòng quay luân chuyển ngành.

### C. Tab Kinh Tế Vĩ Mô (`MacroDashboard.jsx`) — MACRO REGIME, YIELD CURVE & MULTI-ASSET
* **Giao diện tập trung toàn diện cho phân tích kinh tế vĩ mô, thị trường nợ & phân bổ tài sản**:
  1. **Chu Kỳ Kinh Tế 5 Pha (Macro Regime)**: Xác định pha hiện tại (Phục hồi, Mở rộng, Quá nhiệt, Suy thoái, Chậm lại), Macro Clock, Tăng trưởng GDP vs Lạm phát, Tâm lý Risk-On / Risk-Off.
  2. **Điểm Rủi Ro Vĩ Mô 4 Tầng (Risk Score 0-100)**: Phân rã 4 tầng rủi ro (Tiền tệ, Tài khóa, Lạm phát, Thanh khoản), Phân loại Bucket [B1-B5].
  3. **Giám Sát Đường Cong Lợi Suất 17 Kỳ Hạn (Yield Curve)**: Đường cong TPCP Việt Nam vs US Treasury, Spread 10Y-2Y, Cảnh báo đảo ngược đường cong & Tóm tắt áp lực căng thẳng thị trường nợ (LSS).
  4. **Cố Vấn Phân Bổ 4 Loại Tài Sản & Chênh Lệch Giá Vàng**: Ma trận kịch bản phân bổ Cổ phiếu, Trái phiếu, Vàng, Tiền mặt + Đo độ chênh lệch vàng miếng SJC & nhẫn PNJ 999.9 so với giá quốc tế quy đổi + Lưới 6 chỉ số liên thị trường (USD/VND, TPCP 10Y, Lãi suất SBV, CPI, Brent, Vàng).
  5. **Kho 95 Chỉ Số TradingEconomics**: Tra cứu 95 chỉ số theo 10 phân nhóm kinh tế vĩ mô có tìm kiếm tức thì.

### D. Tab Định Giá Cổ Phiếu (`ValuationDashboard.jsx`) — SINGLE-STOCK DEEP DIVE
* **Loại bỏ hoàn toàn**:
  * Các khối vĩ mô và chỉ số VN-Index (đã chuyển sang `MacroDashboard.jsx`).
  * Các tag gợi ý nhanh (Quick Tags) gây rối mắt.
  * Bảng định giá đa mã (Multi-stock table) rườm rà.
* **Giao diện tập trung chuyên sâu cho 1 mã đang tra cứu**:
  1. **Khung Tra Cứu Tự Do**: Cho phép nhập bất kỳ mã cổ phiếu nào trên cả 3 sàn (HOSE, HNX, UPCoM). Nếu là mã mới chưa có trong cache, hệ thống tự động kích hoạt pipeline cào dữ liệu thời gian thực và sinh BCTC.
  2. **Hero Card Giá Trị Nội Tại Hội Tụ**: Điểm hội tụ từ 10 mô hình định lượng (sau khi lọc ngoại lai ±60% và trọng số ngành), tính toán Biên An Toàn (MoS %) và đưa ra khuyến nghị hành động (*Mua gom tích luỹ*, *Theo dõi nắm giữ*, *Cân nhắc chốt lời*).
  3. **Lưới 10 Mô Hình Định Lượng Độc Lập**:
     * Benjamin Graham Dynamic Formula ($V = EPS \times (PE_{\text{base}} + hs \times g) \times \frac{\text{Hằng số}_{\text{vn}}}{y}$)
     * Chiết khấu Cổ tức Gordon DDM (Fade Rate & Cash Flow Backed)
     * Target P/E Multiple (Median chu kỳ 5Y)
     * Target P/B Ngành & Gordon Growth ($V = BVPS \times \frac{ROE - g}{r - g}$)
     * Price / Cash Flow (P/CF Multiple)
     * Price / Sales (P/S Target Multiple)
     * Chiết khấu Dòng tiền Tự do Vốn chủ FCFE ($CFO - CapEx + \Delta\text{Debt}$)
     * Thu nhập Thặng dư Residual Income (RIM / EVA)
     * Book NAV / P/B Chuẩn Hóa ($V = BVPS \times PB_{\text{norm}}$)
     * EV / EBITDA ($7.5x$) & EV / Sales ($1.5x$) Multiple
  4. **Mô Tả Doanh Nghiệp, Xung Lực Kỹ Thuật & Thước Đo Vị Thế 52 Tuần**: Tên đầy đủ, mô tả ngành nghề kinh doanh, sàn niêm yết, khối lượng khớp lệnh, Thước đo vị thế giá 52 tuần (Đáy 52W — Thị giá hiện tại — Đỉnh 52W kèm % từ đáy), Beta, Tech Score, Hiệu suất từ 1 tuần đến 5 năm.
  5. **4 Chế Độ Xem Báo Cáo Tài Chính Chuyên Sâu**:
     * *BCTC Chi Tiết*: 122+ chỉ tiêu KQKD, CĐKT, LCTT trong 8 quý và 5 năm.
     * *54 Chỉ Số Tài Chính & DuPont*: Phân rã 3 nhân tố ROE (Biên ròng × Vòng quay tài sản × Đòn bẩy tài chính).
     * *Cổ Tức & Cổ Đông*: Lịch sử chi trả cổ tức và danh sách cổ đông lớn.
     * *Giải Phẫu Công Thức*: Chi tiết công thức toán học, tham số lãi suất và WACC.
  6. **Raw JSON Inspector**: Xem trực tiếp, tìm kiếm và sao chép nội dung các file JSON trong hệ thống.

---

## 5. Cẩm Nang Xử Lý Dữ Liệu & "6 Bẫy Số Liệu TTCK Việt Nam"

Tất cả các module trích xuất dữ liệu tài chính cần tham chiếu tài liệu tại `docs/reference_knowledge/`:

1. **Bẫy Biến Động Số Lượng Cổ Phiếu**: Cổ tức bằng cổ phiếu, thưởng cổ phiếu và ESOP làm thay đổi số lượng cổ phiếu lưu hành liên tục. **Không dùng số CP cố định** để tính EPS/BVPS cho các năm cũ.
2. **Bẫy Đơn Vị Tính**: Phân biệt rõ giữa *Nghìn đồng*, *Triệu đồng*, *Tỷ đồng* và *Đồng/cổ phiếu*. Luôn chuẩn hóa đơn vị trước khi đưa vào công thức định giá.
3. **Bẫy LNST Cổ Đông Công Ty Mẹ**: Định giá cổ phiếu niêm yết **bắt buộc** dùng Lợi nhuận sau thuế của Cổ đông Công ty mẹ (Net Income to Parent Company), không dùng Lợi nhuận sau thuế Hợp nhất.
4. **Bẫy Giá Chưa Điều Chỉnh (Unadjusted Price)**: Khi tính P/E và P/B trong quá khứ, phải đối chiếu giá thị trường tại thời điểm đó với EPS/BVPS tương ứng hoặc quy đổi theo hệ số điều chỉnh (Split-adjusted).
5. **Bẫy Vốn Hóa Thị Trường (Market Cap)**: Trích xuất trực tiếp vốn hóa thị trường từ API nguồn hoặc tính bằng `Giá_thị_trường × Số_CP_lưu_hành_hiện_tại`.
6. **Bẫy Dữ Liệu BCTC Chưa Kiểm Toán**: BCTC Quý 4 chưa kiểm toán thường có sự điều chỉnh chênh lệch lớn sau khi kiểm toán công bố vào tháng 3 - tháng 4 năm sau.

---

## 6. Quy Tắc Sandbox & Thực Thi Terminal

* **Sandbox Ưu Tiên**: Mọi lệnh shell cần cố gắng chạy trong chế độ tiêu chuẩn (`BypassSandbox: false`).
* **Bypass Sandbox Khi Cần Thiết**: Chỉ bật `BypassSandbox: true` cho:
  * Lệnh build Vite (`npm run build` yêu cầu quyền ghi file tạm tại root project).
  * Lệnh chạy mạng hoặc công cụ nhị phân bên ngoài (`uv`, `git`).
* **Tính Nhất Quán**: Khi re-run lệnh với `BypassSandbox: true`, giữ nguyên `toolAction` và `toolSummary`. Không dùng cú pháp `cd` trong các câu lệnh.

---

## 7. Cấu Trúc Thư Mục Chuẩn

```
stock/
├── AGENTS.md                          # Cẩm nang vận hành AI Agent (File này)
├── package.json                       # Cấu hình dự án Frontend (React + Vite)
├── vite.config.js                     # Cấu hình Vite bundler
├── server.js                          # Express Server chính (Local/Production)
├── server/
│   └── routes/
│       ├── valuationRoutes.js         # API endpoints cho định giá, BCTC, sync JSON
│       └── ...
├── src/
│   ├── App.jsx                        # Root React Component & Tab Router
│   ├── components/
│   │   ├── Dashboard.jsx              # Tab Tổng quan danh mục
│   │   ├── MarketDashboard.jsx        # Tab Thị trường chứng khoán, VN-Index & 10 nhóm ngành
│   │   ├── MacroDashboard.jsx         # Tab Phân tích Kinh tế Vĩ Mô, Regime 5 pha & Đa tài sản
│   │   ├── ValuationDashboard.jsx     # Tab Tra cứu & Định giá cổ phiếu chuyên sâu
│   │   ├── StockDetailModal.jsx       # Modal Sổ cái Lãi/Lỗ thuần túy
│   │   ├── TransactionHistory.jsx     # Tab Lịch sử mua/bán & FIFO P/L
│   │   ├── DcaPlannerView.jsx         # Tab Kế hoạch DCA đa tầng
│   │   └── ...
│   └── utils/
│       ├── api.js                     # Client API connector
│       ├── format.js                  # Định dạng tiền tệ, ngày tháng, màu sắc P/L
│       └── stockAnalytics.js          # Thuật toán tính toán hiệu suất danh mục
├── scripts/
│   ├── fetchers/                      # Phân hệ thu thập dữ liệu độc lập
│   │   ├── base.py                    # BaseFetcher (HTTP, rate limiting, retry)
│   │   ├── market_fetcher.py          # MarketFetcher (TradingView Scanner, Quotes)
│   │   ├── financial_fetcher.py       # FinancialFetcher (vnstock/TCBS BCTC, Ratios, Events)
│   │   ├── macro_fetcher.py           # MacroFetcher (HNX Yield, SBV, Yahoo, SJC)
│   │   ├── vietstock_valuation_fetcher.py # VietstockValuationFetcher (Lịch sử định giá P/E, P/B VN-Index 25 năm)
│   │   ├── market_valuation_history_fetcher.py # MarketValuationHistoryFetcher (Định giá lịch sử Google Sheets)
│   │   └── tradingeconomics_fetcher.py # TradingEconomicsFetcher (95 chỉ số vĩ mô 10 nhóm)
│   ├── sync_fundamentals.py           # Controller đồng bộ định giá & kỹ thuật
│   ├── fetch_financial_reports.py     # Controller trích xuất 122+ chỉ tiêu BCTC & 54 Ratios
│   ├── fetch_macro_valuation.py       # Controller định giá vĩ mô & nhiệt kế VN-Index
│   ├── run_full_pipeline.py           # Điều phối toàn bộ luồng dữ liệu tự động
│   ├── test_valuation_engine.py       # Bộ Unit Test kiểm thử 11 test cases định giá
│   └── lib/
│       ├── valuation_engine.py        # Enterprise Stock Valuation Engine (Single Source of Truth)
│       ├── valuation_models.py        # Backward Compatibility Bridge re-exporting engine
│       ├── market_valuation_analyzer.py # Động cơ phân tích thống kê 4 cửa sổ, Composite Signal & Cảnh báo Z>2
│       ├── financial_taxonomy.py      # Từ điển chuẩn hóa chỉ tiêu BCTC Việt Nam
│       ├── macro_regime.py            # Logic 5-pha Regime, Risk Score 4 tầng, Luân chuyển 10 ngành GICS
│       ├── macro_advisor.py           # Logic phân tích kinh tế vĩ mô & chu kỳ lãi suất
│       └── rate_limiter.py            # Quản lý giới hạn tần suất gọi API
├── data/
│   ├── fundamentals_cache.json        # Cache định giá & kỹ thuật
│   ├── macro_valuation.json           # Cache vĩ mô, chu kỳ regime & lãi suất
│   ├── macro_indicators.json          # Cache 95 chỉ số TradingEconomics theo 10 phân nhóm
│   ├── market_valuation_history.json  # Cache định giá lịch sử 10 năm P/E, P/S, Vốn hóa Google Sheets
│   ├── vnindex_valuation_cache/       # Cache dữ liệu định giá Vietstock VN-Index 25 năm
│   ├── supported_stocks.json          # Danh sách mã được hỗ trợ
│   ├── financials/                    # BCTC JSON chuẩn hóa từng mã (<MÃ>.json)
│   └── stock.db                       # SQLite Database
└── docs/
    └── reference_knowledge/           # Cẩm nang tri thức tài chính & công thức định giá
```
