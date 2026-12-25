import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outPath =
  process.argv[2] ||
  path.join(root, 'dist', 'saficod-standalone.html');

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
const engineJs = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8');
const dataJs = fs.readFileSync(path.join(root, 'js/data.js'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');

html = html.replace(
  '<link rel="stylesheet" href="css/styles.css" />',
  () => `<style>\n${css}\n</style>`
);

html = html.replace(
  '<script src="js/engine.js"></script>\n  <script src="js/data.js"></script>\n  <script src="js/app.js"></script>',
  () => `<script>\n${engineJs}\n</script>\n<script>\n${dataJs}\n</script>\n<script>\n${appJs}\n</script>`
);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Bundled standalone HTML -> ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);
