# Forge Custom UI – Issue Panel: Learning Guide

A practical guide for developers who are new to Atlassian Forge. This document walks through every decision made when building this app, explaining *why* each piece exists, not just *what* it does.

---

## 1. What We Built

A Jira **issue panel** that shows the labels assigned to an issue. The panel appears inside every Jira issue view as a collapsible sidebar section.

Architecture at a glance:

```
Browser (Jira)
 └── iframe (Forge Custom UI)
       └── React app  (static/app/src/)
             │
             │  invoke('fetchLabels')   [via @forge/bridge]
             ▼
       Forge backend resolver  (src/index.js)
             │
             │  .asUser().requestJira(...)
             ▼
       Jira REST API  /rest/api/3/issue/{key}?fields=labels
```

---

## 2. Key Forge Concepts

### 2.1 Forge App Types

Forge supports two UI paradigms:

| Paradigm | What it is | Restrictions |
|---|---|---|
| **UI Kit** | Atlassian-provided React components rendered by Forge | Only `@forge/react` components allowed |
| **Custom UI** | Your own React/HTML/CSS in an iframe | Full React + npm ecosystem, but no direct DOM access to Jira |

This app uses **Custom UI** because it needs the full React 18 ecosystem and custom styling.

### 2.2 manifest.yml – The App's Blueprint

`manifest.yml` is the single source of truth for what your app does and what it can access.

```yaml
modules:
  jira:issuePanel:         # registers the panel in every Jira issue
    - key: custom-ui-issue-panel-hello-world-panel
      resource: main       # which frontend bundle to load
      resolver:
        function: resolver # which backend function handles invoke() calls
      viewportSize: medium
      title: custom-ui-issue-panel

resources:
  - key: main
    path: static/app/build # Forge uploads the files in this directory

permissions:
  scopes:
    - read:jira-work       # allows reading issue data via the Jira REST API
```

**Why `static/app/build` not `static/app/src`?**
Forge uploads pre-compiled assets to its CDN at deploy time. It cannot run a build step — it needs the finished HTML/JS/CSS files. The `build/` directory is what Vite outputs after `npm run build`.

### 2.3 The `@forge/bridge` Package

Custom UI runs inside an iframe and is **sandboxed** — it cannot make direct HTTP calls to Jira. `@forge/bridge` is the communication layer between the iframe and the Forge platform.

Two functions we use:

```js
// Call a named backend resolver function
const result = await invoke('fetchLabels');

// Subscribe to a Jira platform event
const subscription = await events.on('JIRA_ISSUE_CHANGED', callback);
// Later, to stop listening:
subscription.unsubscribe();
```

### 2.4 Resolvers – The Backend

`src/index.js` defines resolver functions. These run on Forge's server-side Node.js runtime, not in the browser.

```js
resolver.define('fetchLabels', async (req) => {
  // req.context.extension contains the current Jira issue/project context
  const key = req.context.extension.issue.key;

  // .asUser() makes the API call on behalf of the logged-in user,
  // so Jira's own permission system is respected automatically.
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${key}?fields=labels`
  );

  const data = await res.json();
  return data.fields.labels;
});
```

**Why `.asUser()` instead of `.asApp()`?**
- `.asUser()` — the request is authorised as the current Jira user. If they lack permission to read an issue, the API returns 403 (correct behaviour).
- `.asApp()` — the request uses the app's own service account. You must manually implement permission checks, which is error-prone.

---

## 3. Project Structure

```
custom-ui-issue-panel/
├── manifest.yml          # App configuration — modules, resources, permissions
├── package.json          # Backend deps (@forge/resolver, @forge/api)
├── src/
│   └── index.js          # Backend resolver functions
└── static/
    └── app/              # Frontend React app (Vite)
        ├── index.html    # HTML shell served by Forge CDN
        ├── vite.config.js
        ├── package.json  # Frontend deps (react, @forge/bridge)
        └── src/
            ├── main.jsx  # React 18 entry point (createRoot)
            └── App.jsx   # Main component — fetches & displays labels
```

---

## 4. Vite Configuration

```js
// static/app/vite.config.js
export default defineConfig({
  plugins: [react()],
  base: './',           // ← CRITICAL
  build: {
    outDir: 'build',    // matches manifest.yml resources[].path
  },
});
```

### Tại sao `base: './'` là bắt buộc — giải thích từ đầu

#### CDN của Forge là gì?

Khi bạn chạy `forge deploy`, Forge **tải toàn bộ thư mục `build/` lên server lưu trữ file của Atlassian** (gọi là CDN — Content Delivery Network, hiểu đơn giản là kho chứa file tĩnh trên internet). File `index.html`, file JS, file CSS của bạn được đặt ở một địa chỉ riêng, ví dụ:

```
https://cdn.atlassian.com/<FORGE_APP_ID>/build/index.html
https://cdn.atlassian.com/<FORGE_APP_ID>/build/assets/index-abc123.js
```

Khi người dùng mở issue trong Jira, Forge nhúng app của bạn vào một **iframe** (một cửa sổ nhỏ bên trong trang Jira). Iframe đó tải `index.html` từ CDN — **không phải từ Jira**.

---

#### "Jira domain" là gì?

Trang Jira của bạn có địa chỉ dạng:
```
https://toanba.atlassian.net
```
Đây là "Jira domain". Người dùng đang đứng ở trang này khi xem issue.

---

#### Vấn đề xảy ra khi KHÔNG có `base: './'`

Vite mặc định tạo ra **đường dẫn tuyệt đối** (absolute path) cho asset:

```html
<!-- build/index.html — KHÔNG CÓ base: './' -->
<script src="/assets/index-abc123.js"></script>
```

Dấu `/` ở đầu có nghĩa là: *"lấy file này từ gốc của domain hiện tại"*.

Nhưng iframe đang tải `index.html` từ CDN (`cdn.atlassian.com`), trong khi người dùng đang đứng ở `toanba.atlassian.net`. Browser sẽ hiểu dòng trên là:

```
→ Tải: https://toanba.atlassian.net/assets/index-abc123.js
```

File đó không tồn tại ở Jira — nó chỉ có trên CDN của Forge. Kết quả: **404, panel trắng hoàn toàn**.

---

#### Khi CÓ `base: './'` — đúng cách

Vite tạo ra **đường dẫn tương đối** (relative path):

```html
<!-- build/index.html — CÓ base: './' -->
<script src="./assets/index-abc123.js"></script>
```

`./` có nghĩa là: *"lấy file này cùng thư mục với `index.html` đang chạy"*.

`index.html` đang chạy ở `cdn.atlassian.com/<ID>/build/`, nên browser hiểu là:

```
→ Tải: https://cdn.atlassian.com/<ID>/build/assets/index-abc123.js
```

File đó tồn tại đúng chỗ → **load thành công, panel hiển thị bình thường**.

---

#### Tóm tắt bằng hình ảnh

```
Người dùng mở Jira issue
         │
         ▼
  toanba.atlassian.net  ← "Jira domain" (trang Jira)
         │
         │  Jira nhúng iframe vào trang
         ▼
  cdn.atlassian.com/<ID>/build/index.html  ← "Forge CDN" (nơi chứa app)
         │
         │  index.html yêu cầu tải JS
         │
         ├── base: './'  →  ./assets/...  →  CDN  ✅ tìm thấy
         └── không có    →  /assets/...   →  Jira domain ❌ 404
```

**To verify this yourself:** remove `base: './'` from `vite.config.js`, run `npm run build`, and inspect `build/index.html`. You will see `/assets/...` instead of `./assets/...`.

---

## 5. React 18 Entry Point

```jsx
// static/app/src/main.jsx
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

React 18 replaced `ReactDOM.render()` with `ReactDOM.createRoot()`. The older API still works but logs a deprecation warning. `createRoot` unlocks concurrent rendering features and is the required API going forward.

---

## 6. Event Subscription and Cleanup

```jsx
useEffect(() => {
  loadLabels(); // fetch on mount

  // events.on returns Promise<Subscription>
  const subscriptionPromise = events.on('JIRA_ISSUE_CHANGED', () => {
    loadLabels(); // re-fetch whenever the issue is edited
  });

  // React calls this cleanup function when the component unmounts.
  // We await the promise before unsubscribing to avoid a race condition.
  return () => {
    subscriptionPromise.then((sub) => sub.unsubscribe());
  };
}, []);
```

Without `unsubscribe()`, every time React remounts the component (e.g. during Strict Mode's double-invoke in development), a new listener is added but the old one is never removed — leading to duplicate fetch calls and memory leaks.

---

## 7. Implementation Steps (Reproducing from Scratch)

1. **Create the Forge app**
   ```bash
   forge create -t jira-issue-panel-ui-kit my-panel
   # (then convert the frontend to Custom UI manually)
   ```

2. **Set up the Vite frontend**
   ```bash
   mkdir -p static/app/src
   cd static/app
   npm init -y
   npm install react react-dom @forge/bridge
   npm install -D vite @vitejs/plugin-react
   ```

3. **Add `vite.config.js`** with `base: './'` and `outDir: 'build'`

4. **Create `index.html`**, `src/main.jsx`, and `src/App.jsx`

5. **Update `manifest.yml`** — set `resources[].path` to `static/app/build`

6. **Build the frontend**
   ```bash
   cd static/app && npm run build
   ```

7. **Validate the manifest**
   ```bash
   forge lint
   ```

8. **Deploy**
   ```bash
   forge deploy --non-interactive -e development
   ```

9. **Install** (first time only)
   ```bash
   forge install --non-interactive --site YOUR-SITE.atlassian.net --product jira --environment development
   ```

10. **Open any Jira issue** — you should see the panel with labels listed.

---

## 8. Answering the Requirement Questions

### Q1: Điều gì xảy ra nếu bỏ `base: './'` khỏi `vite.config.js`?

File `build/index.html` sẽ dùng đường dẫn tuyệt đối (`/assets/index.js`). Khi Forge nhúng app vào iframe, browser đọc `/assets/...` và tìm file đó tại domain của Jira (`toanba.atlassian.net`) — không phải tại CDN của Forge nơi file thực sự tồn tại. Kết quả: 404 cho toàn bộ JS/CSS, panel trắng hoàn toàn.

Bạn đã tự kiểm chứng điều này ở Bước 4 — xóa `base: './'`, deploy, và thấy panel trắng.

### Q2: Tại sao `resources[].path` trỏ đến `/build` thay vì `/src`?

#### Forge chỉ là "người vận chuyển", không phải "người xây dựng"

Khi bạn chạy `forge deploy`, Forge **chỉ đơn giản lấy toàn bộ files trong thư mục `resources[].path` và upload lên CDN**. Nó không chạy `npm install`, không chạy `npm run build`, không hiểu JSX hay TypeScript. Forge là người vận chuyển — nó cần nhận hàng đã đóng gói sẵn.

---

#### `src/` chứa gì? Browser có đọc được không?

```
static/app/src/
├── App.jsx       ← JSX syntax — browser KHÔNG hiểu
└── main.jsx      ← import statements dạng ES module — browser KHÔNG chạy được trực tiếp
```

File `.jsx` chứa cú pháp như `<div>` bên trong JavaScript — đây **không phải JavaScript hợp lệ**. Browser không có khả năng dịch JSX. Nếu Forge upload thư mục `src/` lên CDN, browser sẽ tải về nhưng không thể chạy → panel trắng.

---

#### `build/` chứa gì? Tại sao browser đọc được?

Sau khi chạy `npm run build`, Vite **biên dịch** toàn bộ `src/` thành:

```
static/app/build/
├── index.html                        ← HTML hoàn chỉnh, có link đến JS
└── assets/
    └── index-BpchZzUD.js            ← JavaScript thuần, không còn JSX
```

Quá trình Vite thực hiện:
- **Dịch JSX** → JavaScript thuần (`<App />` → `React.createElement(App, null)`)
- **Bundle** → gộp hàng trăm file `import` thành 1–2 file duy nhất
- **Minify** → nén code, bỏ khoảng trắng/comment để giảm dung lượng
- **Hash tên file** → `index-BpchZzUD.js` (hash đổi mỗi lần build để tránh cache cũ)

Kết quả là file JavaScript mà **bất kỳ browser nào cũng chạy được** mà không cần công cụ hỗ trợ.

---

#### Tóm tắt

```
src/App.jsx  ──[Vite build]──►  build/assets/index.js
  (JSX, raw)                      (JS thuần, browser hiểu)
       │                                    │
       │  Forge KHÔNG thể upload cái này    │  Forge upload cái này ✅
       ▼                                    ▼
  Browser: ❌ không hiểu JSX         Browser: ✅ chạy bình thường
```

`manifest.yml` phải trỏ đến `build/` vì đó là **output đã biên dịch** — thứ duy nhất browser và Forge CDN có thể phục vụ đúng cách.
---

## 9. forge tunnel + Vite Watch — Development Workflow

### Cách chạy

Mở **2 terminal song song**:

```bash
# Terminal 1 — backend tunnel (hot-reload resolver)
forge tunnel

# Terminal 2 — frontend auto-rebuild
cd static/app
npx vite build --watch
```

### Workflow khi phát triển

1. Sửa code trong `src/App.jsx` (hoặc bất kỳ file frontend nào)
2. Lưu file → Vite tự rebuild trong ~100–150ms (thấy ngay trong Terminal 2)
3. Reload trang Jira (F5) → thấy thay đổi trong ~3 giây tổng

### So sánh thời gian thực tế (đo được)

| Phương pháp | Thời gian |
|---|---|
| `forge deploy` thông thường | **42 giây** |
| Tunnel + Vite watch + reload trang | **~3 giây** |
| Chỉ Vite rebuild (không tính reload) | **~150ms** |

**Nhanh hơn ~14 lần** so với deploy thông thường.

### Tại sao vẫn cần reload trang?

`vite build --watch` chỉ rebuild file tĩnh trong `build/`. Forge tunnel phục vụ file đó khi trình duyệt request — không có HMR (Hot Module Replacement) thật. Mỗi lần reload, trình duyệt tải bản build mới nhất.

### Khi nào phải `forge deploy` thật?

- Thêm/sửa scope trong `manifest.yml` → bắt buộc deploy + reinstall
- Sửa `manifest.yml` (module, resource path) → bắt buộc deploy + restart tunnel
- Muốn thay đổi lên production/staging → phải deploy

### Lợi ích chính

Forge tunnel tách biệt **vòng lặp phát triển** (code → xem kết quả) khỏi **vòng lặp deploy** (đóng gói → upload → CDN). Khi đang xây dựng UI, bạn không cần quan tâm đến thời gian deploy — chỉ cần save + reload là thấy ngay.
