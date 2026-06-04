Bài tập 4.2 – getContext() và requestJira()

Mục tiêu: Thực hành 2 bridge APIs quan trọng nhất trong Custom UI.

Yêu cầu:

Trong App.jsx: dùng getContext() để lấy context, hiển thị bảng debug info

Dùng requestJira() (KHÔNG dùng invoke) để gọi Jira API lấy issue details

Hiển thị: key, summary, status, priority, assignee, created date

CSS tùy chỉnh: bảng với border, alternating row colors — không thể làm trong UI Kit!

Thêm showFlag() sau khi data load xong: "Issue loaded: PROJ-123"

Gợi ý requestJira() để lấy issue:

Gợi ý requestJira()

import { requestJira, getContext } from '@forge/bridge';

 

const ctx = await getContext();

const issueKey = ctx.extension?.issue?.key;

 

const res = await requestJira(

`/rest/api/3/issue/${issueKey}?fields=summary,status,priority,assignee,created`

);

const issue = await res.json();