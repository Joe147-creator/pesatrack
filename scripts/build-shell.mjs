import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = readFileSync('js/modules/page-shell.js', 'utf8');

const navMatch = source.match(/const navigation = (\[[\s\S]*?\n\]);/);
const tplMatch = source.match(/insertAdjacentHTML\('afterbegin', `([\s\S]*?)`\);/);

if (!navMatch || !tplMatch) {
  throw new Error('Could not extract navigation or shell template from js/modules/page-shell.js');
}

const navigation = new Function(`return ${navMatch[1]}`)();
const template = tplMatch[1];

const boot =
  "<script>try{if(localStorage.getItem('pesatrack_sidebar')==='collapsed')document.body.classList.add('sidebar-collapsed')}catch(e){}</script>";

const mountRegex = /(<div[^>]*\bdata-app-shell\b[^>]*>)([\s\S]*?)(<\/div>\s*<\/body>)/;
const headingRegex = /<div class="page-heading[\s"]/;

for (const file of readdirSync('pages').filter((f) => f.endsWith('.html')).sort()) {
  const id = file.replace(/\.html$/, '');
  const filePath = `pages/${file}`;
  let html = readFileSync(filePath, 'utf8');

  const links = navigation
    .map(
      (n) =>
        `<a class="sidebar__link" href="${n.href}"${n.id === id ? ' aria-current="page"' : ''}>` +
        `<span class="sidebar__link-icon" aria-hidden="true">${n.icon}</span>` +
        `<span class="sidebar__link-label">${n.label}</span></a>`
    )
    .join('');

  const shell = template.replace('${links}', links).trimEnd();
  const label = navigation.find((n) => n.id === id)?.label ?? id;

  const context =
    id === 'dashboard'
      ? '<div class="page-context page-context--dashboard"><span class="page-context__indicator">Main dashboard</span></div>'
      : `<div class="page-context"><nav class="page-context__breadcrumb" aria-label="Breadcrumb"><a href="dashboard.html">Dashboard</a><span aria-hidden="true">/</span><span aria-current="page">${label}</span></nav><a class="button page-context__back" href="dashboard.html">← Back to Dashboard</a></div>`;

  const adSlot =
    `\n<section class="ad-slot" data-ad-slot="${id}-footer" aria-label="Sponsored" hidden>` +
    `<span class="ad-slot__label">Sponsored</span><div class="ad-slot__body"></div></section>`;

  // Normalize boot script placement to right after <body ...>
  html = html.replace(
    /<script>try\{if\(localStorage\.getItem\('pesatrack_sidebar'\)==='collapsed'\)document\.body\.classList\.add\('sidebar-collapsed'\)\}catch\(e\)\{\}<\/script>\s*/g,
    ''
  );
  html = html.replace(/<body\b[^>]*>/, (m) => `${m}\n${boot}`);

  // Extract <main ...>...</main> if present
  const mainMatch = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/);
  if (!mainMatch || !mountRegex.test(html)) {
    console.warn(`Skipped ${file}: missing data-app-shell or <main>`);
    continue;
  }

  let mainHtml = mainMatch[0];
  mainHtml = mainHtml.replace(/<div class="page-context[\s\S]*?(?=<div class="page-heading[\s"])/, '');
  if (headingRegex.test(mainHtml)) {
    mainHtml = mainHtml.replace(headingRegex, (m) => `${context}\n${m}`);
  }
  mainHtml = mainHtml.replace(/<section class="ad-slot"[\s\S]*?<\/section>\s*(?=<\/main>)/, '');
  mainHtml = mainHtml.replace('</main>', `${adSlot}\n</main>`);

  // Ensure shell ends with <div class="app-main">... and closes cleanly inside data-app-shell
  const normalizedShell = shell.includes('data-page-content')
    ? shell.replace(/<main\b[^>]*>[\s\S]*?<\/main>/, mainHtml)
    : `${shell.replace(/<\/div>\s*$/, '')}\n  <div class="app-main">\n    ${mainHtml}\n  </div>`;

  html = html.replace(mountRegex, (_, openShell, _inner, closeTail) => {
    const wrapped = normalizedShell.trimEnd().endsWith('</div>')
      ? normalizedShell
      : `${normalizedShell}\n</div>`;
    return `${openShell}\n${wrapped}\n${closeTail}`;
  });

  writeFileSync(filePath, html);
  console.log(`Baked ${file}`);
}