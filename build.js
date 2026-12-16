/* Builds dist/index.html: one self-contained file (styles, food data, app). */
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const js = ['ui/foods.js', 'ui/core.js', 'ui/feel.js', 'ui/calc.js', 'ui/screens-food.js', 'ui/screens-home.js', 'ui/figure.js', 'ui/pranart.js', 'ui/yoga.js', 'ui/breath.js','ui/meds.js', 'ui/plan.js', 'ui/trends.js', 'ui/sleep.js', 'ui/psched.js', 'ui/brain.js', 'ui/rewards.js', 'ui/bpplan.js', 'ui/ai.js', 'ui/health.js', 'ui/dishpic.js', 'ui/dashplan.js', 'ui/activity.js', 'ui/exercise.js', 'ui/insights.js', 'ui/screens-more.js', 'ui/midnight.js', 'ui/body.js']
  .map((f) => '/* ' + f + ' */\n' + R(f)).join('\n;\n');
const fonts = [400, 500, 600, 700].map((w) => '@font-face{font-family:Outfit;font-weight:' + w + ';font-display:swap;src:url(data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, 'ui/fonts/outfit-latin-' + w + '-normal.woff2')).toString('base64') + ') format("woff2")}').join('\n') + '\n' + [400, 500, 600, 700].map((w) => '@font-face{font-family:In;font-weight:' + w + ';font-display:swap;src:url(data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, 'ui/fonts/inter-latin-' + w + '-normal.woff2')).toString('base64') + ') format("woff2")}').join('\n') + '\n@font-face{font-family:Mi;font-display:swap;src:url(data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, 'ui/fonts/michroma-latin-400-normal.woff2')).toString('base64') + ') format("woff2")}';
let html = R('ui/index.tpl.html').replace('/*CSS*/', () => fonts + '\n' + R('ui/style.css') + '\n' + R('ui/theme.css') + '\n' + R('ui/glass.css') + '\n' + R('ui/health.css') + '\n' + R('ui/exercise.css') + '\n' + R('ui/midnight.css')).replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/index.html'), html);
fs.cpSync(path.join(__dirname, 'img'), path.join(__dirname, 'dist/img'), { recursive: true });
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
