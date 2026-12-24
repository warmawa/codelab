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

运行环境说明：Python / C / C++ / Java 内嵌教学版解释器，打开即可用；Python 可在练习场切换真实 Pyodide 模式；JavaScript 在隔离 Worker 中运行；HTML/CSS 在沙箱 iframe 中实时预览。

## 问题反馈

- 站内右上角 💬 按钮：自动附上当前页面与最近一次运行的代码，可一键跳转 GitHub 提交 Issue，或复制 / 下载后发邮件
- 直接提 Issue：<https://github.com/warmawa/codelab/issues>

## 项目结构

```
index.html         构建产物（部署用，已内联全部样式、脚本、课程数据）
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

## 本地构建

修改 `src/` 下的文件后，在仓库根目录执行：

```bash
node src/build.mjs index.html
```

需要 Node.js 18+，无第三方依赖。构建后 `index.html` 约 870 KB。提交并推送到 `main` 分支后，GitHub Pages 会自动重新发布。

## 说明

- 在线运行依赖 CDN 资源（CodeMirror、Pyodide 等），首次打开需要联网；建议使用 Edge / Chrome 等现代浏览器。
- 所有学习进度仅保存在浏览器本地存储（localStorage），不会上传到任何服务器。

## License

仅用于学习与教学交流。
