# 码上学 CodeLab · 交互式编程语言学习站

边学边练的交互式编程学习站，浏览器打开就能学。纯静态站点，无需后端，无需注册。

## 在线访问

**<https://warmawa.github.io/codelab/>**

> 如果这个项目对你有帮助，欢迎点个 Star ⭐，也欢迎把链接分享给正在学编程的同学。

## 能学什么

- **7 门课程**：Python、C、C++、Java、JavaScript、HTML/CSS、数据结构与算法
- **67 节互动课**：每节都带可运行示例，改完点「运行」立刻看到结果
- **67 道动手练习**：自动评测 + 错因诊断，做错自动进错题本，按 1 / 3 / 7 / 15 / 30 天间隔复习
- **自由练习场**：多语言切换、标准输入自测、代码下载与分享
- **学习路线、语言对比表、常见报错词典**：从「先学哪门」到「这个报错什么意思」都能查
- **学习统计与成就徽章**：学习时长、运行次数、通过率趋势、各课程独立掌握度
- **学习海报**：一键生成进度海报，分享给同学
- **进度备份**：导出 / 导入 JSON，换设备或清缓存不丢进度
- **深浅主题**、手机端适配、全站搜索（Ctrl K）
- **手机端全屏编辑**：课程示例、动手练习、练习场里的代码块都带「全屏」按钮，写完点「退出」或按 Esc 返回
- **首屏信任提示**：免费使用、免注册、学习进度只存本机、开源代码可查

运行环境说明：Python / C / C++ / Java 内嵌教学版解释器，打开即可用；Python 可在练习场切换真实 Pyodide 模式；JavaScript 在隔离 Worker 中运行；HTML/CSS 在沙箱 iframe 中实时预览。

## 问题反馈

- 站内右上角 💬 按钮：自动附上当前页面与最近一次运行的代码，可一键跳转 GitHub 提交 Issue，或复制 / 下载后发邮件
- 直接提 Issue：<https://github.com/warmawa/codelab/issues>

## 项目结构

```
index.html         构建产物（部署用，已内联全部样式、脚本、课程数据）
analytics.js       访问统计配置（默认关闭，填 ID 即开启）
fonts/             自托管等宽字体 JetBrains Mono（拉丁子集，约 40KB）
og-cover.png       社交分享封面图（1200×630）
robots.txt / sitemap.xml
src/               源工程
  template.html    页面骨架（meta、导航、弹窗）
  style.css        全部样式
  app.js           应用逻辑（路由、课程渲染、练习、统计、海报…）
  engine.js        C/C++/Java/DSA 等教学解释器
  pylite.js        Python 教学解释器
  worker.js        代码运行调度
  content/         课程、练习、项目课数据（JSON）
  build.mjs        构建脚本
  og-cover.html    分享封面源文件
```

## 访问统计（默认关闭）

站点默认不加载任何统计脚本、不发任何统计请求。需要看访问量和学习漏斗时，编辑根目录的 `analytics.js`，任选一种填入对应的 ID（改完直接刷新页面生效，不需要重新构建）：

| 方式 | 注册地址 | 填写的字段 | 特点 |
| --- | --- | --- | --- |
| Umami Cloud（推荐） | <https://cloud.umami.is> | `umamiId` = Website ID | 隐私友好、界面简洁，免费额度约 10 万事件/月；自建 Umami 可同时改 `umamiSrc` |
| Microsoft Clarity | <https://clarity.microsoft.com> | `clarityId` = Project ID | 免费，带录屏与热力图，用微软账号即可 |
| 百度统计 | <https://tongji.baidu.com> | `baiduId` = `hm.js?` 后的 ID | 国内访问快，无需备案 |

上报的都是匿名页面与操作事件，不包含代码内容、输入文本或任何个人信息：

- `screen`：打开哪个页面（`view=home/lesson/playground/...`，课程页带 `course`、`idx`）
- `code_run`：运行代码（`where=lesson/playground`、`lang`、`ok=0/1`）
- `exercise_run` / `exercise_pass`：练习评测与首次通过（`course`、`lesson`、`independent`）
- `quiz_answer`：小测作答（`ok=0/1`）
- `lesson_done`：完成一节阅读
- `poster_open` / `poster_download` / `poster_share`：学习海报相关
- `feedback_open` / `feedback_copy` / `feedback_download` / `feedback_issue`：反馈入口
- `fullscreen_edit`、`github_click`：全屏编辑开关、点击 GitHub 链接

排查用：把 `debug` 改成 `true` 后，控制台会打印每条事件，最近 200 条同时保存在 `window.__cxEvents`。开启任一统计后，页脚会自动出现「站点仅做匿名访问统计」的说明。

## 本地构建

修改 `src/` 下的文件后，在仓库根目录执行：

```bash
node src/build.mjs index.html
```

需要 Node.js 18+，无第三方依赖。构建后 `index.html` 约 880 KB。提交并推送到 `main` 分支后，GitHub Pages 会自动重新发布。

## 说明

- 中文字体使用系统字体栈（苹方 / 鸿蒙 / 微软雅黑），等宽字体使用 `fonts/` 下自托管的 JetBrains Mono，不再请求第三方字体 CDN。
- 在线运行依赖 CDN 资源（CodeMirror、Pyodide 等），首次打开需要联网；建议使用 Edge / Chrome 等现代浏览器。
- 所有学习进度仅保存在浏览器本地存储（localStorage），不会上传到任何服务器。
- 访问统计需自行在 `analytics.js` 中填 ID 开启，默认关闭；开启后也只上报匿名事件，不含代码内容与个人信息。

## License

仅用于学习与教学交流。
