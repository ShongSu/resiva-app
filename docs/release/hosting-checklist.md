# 托管检查清单（NFR2.25）

**状态：托管还没有选定，本清单暂不执行。** 选定免费托管之后，按下面逐项检查并记录结果。

家人在自己的手机上安装和使用，需要一个 HTTPS 网址（Service Worker 和安装只在 HTTPS 或 `localhost` 下可用）。

## 1. HTTPS

- [ ] 网址以 `https://` 开头。
- [ ] 用 `curl -sI http://<网址>/` 确认返回 301 或 308，跳转到 HTTPS。

## 2. 响应头

托管能设置响应头时，设置下面五个，再用 `curl -sI https://<网址>/` 记录结果：

| 响应头 | 值 | 已设置 | 记录 |
|---|---|---|---|
| `Content-Security-Policy` | `frame-ancestors 'none'` | | |
| `X-Frame-Options` | `DENY` | | |
| `Strict-Transport-Security` | `max-age=31536000` | | |
| `X-Content-Type-Options` | `nosniff` | | |
| `Referrer-Policy` | `no-referrer` | | |

响应头里的 CSP 只放 `frame-ancestors`，其余指令仍由 `index.html` 的 `meta` 标签给出，两者同时生效，互不放宽。

## 3. 托管不能设置响应头时

- [ ] 发布说明的"点击劫持风险"一节已按实际情况填写（风险是什么、为什么接受、以后换托管时再补）。
- 不加 JavaScript 的防嵌入代码：`meta` 标签不支持 `frame-ancestors`，脚本方式可以被绕过；以响应头为准。

## 4. 发布后检查

- [ ] 在手机浏览器打开网址，能安装到主屏幕（iOS 从 Safari 的分享菜单添加）。
- [ ] 断网后重新打开，数据仍在。

## 确认

- 角色：产品负责人
- 日期：
- 结论（通过 / 不通过）：
