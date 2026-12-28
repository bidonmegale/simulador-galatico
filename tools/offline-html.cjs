const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, '../static', file), 'utf8');

// Both editions follow the loading stages and script order in static/index.html.
module.exports = function offlineHtml({ portable = false } = {}) {
  const html = read('index.html')
    .replace('class="brand" href="index.html"', 'class="brand" href="#"')
    .replace(/<link rel="stylesheet" href="style\.css"\s*\/?\s*>/, () =>
      portable
        ? '<style>' + read('style.css') + '</style>'
        : '<link rel="stylesheet" href="static/style.css">',
    )
    .replace(/<script src="([\w-]+\.js)"><\/script\s*>/g, (_, name) => {
      if (!portable) return `<script src="static/${name}"></script>`;
      const source = read(name).replace(/<\/script/gi, '<\\/script');
      return '<script>' + source + '</script>';
    });
  if (portable && /<script[^>]+src=|<link[^>]+href=/i.test(html)) {
    throw new Error('A versão portátil ainda contém recursos externos.');
  }
  if (!portable) return html;
  const { portableTextures } = require('./planet-textures.cjs');
  return html.replace('</body>', () => portableTextures() + '\n  </body>');
};
