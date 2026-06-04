import { useState, useEffect } from 'react';

/**
 * Import ba API từ @forge/bridge:
 *
 *  - view        : object chứa các method liên quan đến UI context của Forge.
 *                  view.getContext() trả về thông tin môi trường hiện tại (issue key,
 *                  accountId, environmentType, v.v.)
 *
 *  - requestJira : gọi Jira REST API trực tiếp từ frontend (trong iframe), không cần
 *                  qua backend resolver. Forge tự xử lý xác thực cho user hiện tại.
 *
 *  - showFlag    : hiển thị một notification nhỏ (flag) trong Jira UI.
 *
 * Lưu ý: getContext KHÔNG phải named export — phải truy cập qua view.getContext().
 */
import { view, requestJira, showFlag } from '@forge/bridge';

function App() {
  // context: kết quả từ view.getContext() — chứa issueKey, accountId, môi trường, v.v.
  const [context, setContext] = useState(null);

  // issue: dữ liệu issue từ Jira REST API
  const [issue, setIssue] = useState(null);

  const [error, setError] = useState(null);

  useEffect(() => {
    /**
     * Toàn bộ logic fetch được đặt trong async IIFE bên trong useEffect,
     * vì useEffect không cho phép trả về Promise trực tiếp.
     */
    const loadData = async () => {
      try {
        /**
         * Bước 1: Lấy context bằng view.getContext()
         *
         * FullContext chứa nhiều thông tin, quan trọng nhất với issuePanel là:
         *   ctx.extension.issue.key  — key của issue đang mở (ví dụ: "PROJ-123")
         *   ctx.accountId            — Atlassian account ID của user hiện tại
         *   ctx.environmentType      — DEVELOPMENT / STAGING / PRODUCTION
         *   ctx.siteUrl              — URL của Jira site
         */
        const ctx = await view.getContext();
        setContext(ctx);

        const issueKey = ctx.extension?.issue?.key;
        if (!issueKey) {
          setError('Không tìm thấy issue key trong context.');
          return;
        }

        /**
         * Bước 2: Gọi Jira REST API bằng requestJira() — KHÔNG dùng invoke()
         *
         * requestJira() khác invoke() ở chỗ:
         *   - invoke()       : gọi một hàm trong backend resolver (src/index.js)
         *   - requestJira()  : gọi thẳng Jira REST API từ frontend, Forge xử lý auth
         *
         * ?fields=... giới hạn các trường trả về để giảm payload.
         * Scope cần thiết: read:jira-work (đã khai báo trong manifest.yml)
         */
        const res = await requestJira(
          `/rest/api/3/issue/${issueKey}?fields=summary,status,priority,assignee,created`
        );

        if (!res.ok) {
          throw new Error(`Jira API trả lỗi ${res.status}: ${res.statusText}`);
        }

        const data = await res.json();
        setIssue(data);

        /**
         * Bước 3: Hiển thị flag sau khi data load xong.
         *
         * showFlag() là đồng bộ (trả về Flag object, không phải Promise).
         * isAutoDismiss: true — flag tự đóng sau vài giây, không cần user đóng tay.
         */
        showFlag({
          id: 'issue-loaded',
          title: `Issue loaded: ${issueKey}`,
          type: 'success',
          isAutoDismiss: true,
        });

      } catch (err) {
        console.error('Lỗi khi load issue:', err);
        setError(err.message || 'Không thể tải dữ liệu issue.');
      }
    };

    loadData();
  }, []); // chạy một lần khi panel mount

  /* ----- Render states ----- */

  if (error) {
    return <div style={styles.error}><strong>Lỗi:</strong> {error}</div>;
  }

  if (!issue || !context) {
    return <div style={styles.loading}>Đang tải...</div>;
  }

  const f = issue.fields;

  // Định dạng ngày tháng cho dễ đọc
  const createdDate = new Date(f.created).toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  /**
   * Dữ liệu hiển thị trong bảng "Issue Details"
   * Lấy từ Jira REST API response (issue.fields)
   */
  const issueRows = [
    { label: 'Key',      value: issue.key },
    { label: 'Summary',  value: f.summary },
    { label: 'Status',   value: <StatusBadge status={f.status?.name} />},
    { label: 'Priority', value: f.priority?.name ?? 'None' },
    { label: 'Assignee', value: f.assignee?.displayName ?? 'Unassigned' },
    { label: 'Created',  value: createdDate },
  ];

  /**
   * Dữ liệu hiển thị trong bảng "Debug: Context Info"
   * Lấy từ view.getContext() — hữu ích để debug và hiểu Forge context
   */
  const contextRows = [
    { label: 'Account ID',   value: context.accountId ?? 'N/A' },
    { label: 'Environment',  value: context.environmentType },
    { label: 'Module Key',   value: context.moduleKey },
    { label: 'Locale',       value: context.locale },
    { label: 'Site URL',     value: context.siteUrl },
  ];

  return (
    <div style={styles.container}>

      {/* ---- Bảng 1: Issue Details ---- */}
      <h4 style={styles.sectionTitle}>Issue Details</h4>
      <DataTable rows={issueRows} />

      {/* ---- Bảng 2: Debug Context Info ---- */}
      <h4 style={{ ...styles.sectionTitle, marginTop: '16px' }}>Debug: Context Info</h4>
      <DataTable rows={contextRows} />

    </div>
  );
}

/**
 * Component bảng dùng chung.
 * rows: Array<{ label: string, value: string }>
 *
 * Alternating row colors (zebra striping) được thực hiện qua CSS inline:
 * hàng chẵn màu trắng, hàng lẻ màu xám nhạt.
 * Đây là kiểu styling KHÔNG THỂ làm trong UI Kit — minh chứng cho
 * sức mạnh của Custom UI với full CSS control.
 */
function DataTable({ rows }) {
  return (
    <table style={styles.table}>
      <tbody>
        {rows.map((row, i) => (
          <tr
            key={row.label}
            style={i % 2 === 0 ? styles.rowEven : styles.rowOdd}
          >
            <td style={styles.labelCell}>{row.label}</td>
            <td style={styles.valueCell}>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ----- Styles ----- */
const styles = {
  container: {
    padding: '4px 0',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: '13px',
    color: '#172b4d',
  },
  sectionTitle: {
    margin: '0 0 8px 0',
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    color: '#5e6c84',
    letterSpacing: '0.05em',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    border: '1px solid #dfe1e6',         // viền ngoài bảng
    borderRadius: '3px',
  },
  rowEven: {
    backgroundColor: '#ffffff',          // hàng chẵn: trắng
  },
  rowOdd: {
    // backgroundColor: '#f4f5f7',          // hàng lẻ: xám nhạt (alternating)
    backgroundColor: '#FFFF00',
  },
  labelCell: {
    padding: '7px 10px',
    fontWeight: 600,
    color: '#5e6c84',
    width: '32%',
    borderRight: '1px solid #dfe1e6',
    borderBottom: '1px solid #dfe1e6',
    fontSize: '12px',
    whiteSpace: 'nowrap',
  },
  valueCell: {
    padding: '7px 10px',
    borderBottom: '1px solid #dfe1e6',
    color: '#172b4d',
    fontSize: '13px',
    wordBreak: 'break-word',
  },
  loading: {
    color: '#5e6c84',
    fontSize: '13px',
    padding: '4px 0',
  },
  error: {
    padding: '8px 12px',
    backgroundColor: '#ffebe6',
    border: '1px solid #ff5630',
    borderRadius: '3px',
    color: '#bf2600',
    fontSize: '13px',
  },
};
/**
 * Component mới: StatusBadge
 * Hiển thị status với màu nền tương ứng — minh chứng hot-reload workflow.
 * Thêm component này không cần forge deploy, chỉ cần lưu file + reload trang.
 */
function StatusBadge({ status }) {
  const colorMap = {
    'In Progress': { bg: '#0052cc', text: '#ffffff' },
    'Done':        { bg: '#00875a', text: '#ffffff' },
    'To Do':       { bg: '#dfe1e6', text: '#172b4d' },
  };
  const color = colorMap[status] ?? { bg: '#dfe1e6', text: '#172b4d' };
  return (
      <span style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: '3px',
        backgroundColor: color.bg,
        color: color.text,
        fontSize: '11px',
        fontWeight: 700,
        textTransform: 'uppercase',
      }}>
        {status}
      </span>
  );
}
export default App;
