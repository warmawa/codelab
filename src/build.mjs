import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const contentDir = fs.existsSync(path.join(dir, 'content'))
  ? path.join(dir, 'content')
  : path.join(root, 'content');
const outPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, '码上学-编程学习站.html');

const css = fs.readFileSync(path.join(dir, 'style.css'), 'utf8');
const engine = fs.readFileSync(path.join(dir, 'engine.js'), 'utf8');
const pylite = fs.readFileSync(path.join(dir, 'pylite.js'), 'utf8');
const worker = fs.readFileSync(path.join(dir, 'worker.js'), 'utf8');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');

const courses = JSON.parse(fs.readFileSync(path.join(contentDir, 'courses.json'), 'utf8'));
const exercises = JSON.parse(fs.readFileSync(path.join(contentDir, 'exercises.json'), 'utf8'));
const projects = JSON.parse(fs.readFileSync(path.join(contentDir, 'projects.json'), 'utf8'));
const data = 'window.COURSE_DATA = ' + JSON.stringify({ courses }) + ';';
const exercisesJs = 'window.EXERCISES = ' + JSON.stringify(exercises) + ';';
const projectsJs = 'window.PROJECT_GUIDE = ' + JSON.stringify(projects) + ';';

function safeJs(js) {
  // 防止内联脚本中出现 </script> 提前闭合
  return js.replace(/<\/script/gi, '<\\/script');
}

// Worker 源码 = 教学解释器（engine + pylite）+ 运行调度（worker.js）
const workerSrc = safeJs(engine + '\n' + pylite + '\n' + worker);

let html = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__WORKER__*/', () => workerSrc);
html = html.replace('/*__DATA__*/', () => safeJs(data));
html = html.replace('/*__EXERCISES__*/', () => safeJs(exercisesJs));
html = html.replace('/*__PROJECTS__*/', () => safeJs(projectsJs));
html = html.replace('/*__APP__*/', () => safeJs(app));

fs.writeFileSync(outPath, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built ${outPath} (${kb} KB, ${courses.length} courses, ${Object.keys(exercises).length} exercises)`);