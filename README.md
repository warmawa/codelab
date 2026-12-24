# 码上学 CodeLab · 交互式编程语言学习站

边学边练的交互式编程学习站，浏览器打开就能学。纯静态单页，全部内容打包在 `index.html` 中，无需构建即可部署。

## 在线访问

GitHub Pages：<https://warmawa.github.io/codelab/>

## 支持内容

- 语言：Python、C、C++、Java、JavaScript、HTML/CSS
- 数据结构与算法
- 在线运行代码、自动评测、错题复习、结课项目课

## 说明

- `index.html` 为完整站点（约 870 KB），样式、脚本、题库与运行时均内联。
- 在线运行依赖 CDN 资源（Pyodide、CodeMirror），首次打开需要联网加载；建议使用现代浏览器（Edge / Chrome）。
- 若需重新生成，可在源工程目录执行 `_build/build.mjs` 后更新 `index.html`。

## License

仅用于学习与教学交流。
