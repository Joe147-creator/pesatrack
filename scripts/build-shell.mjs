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

const mountRegex = /data-app-shell\b[^>]*>/;
const headingRegex = /<div class="page-heading[\s"]/;

for (const file of readdirSync('pages').filter((f) => f.endsWith('.html'))) {
  const id = file.replace(/\.html$/, '');
  const filePath = `pages/${file}`;
  let html = readFileSync(filePath, 'utf8');

  if (html.includes('class="sidebar"')) continue;

  const links = navigation
    .map(
      (n) =>
        `<a class="sidebar__link" href="${n.href}"${n.id === id ? ' aria-current="page"' : ''}>` +
        `<span class="sidebar__link-icon" aria-hidden="true">${n.icon}</span>` +
        `<span class="sidebar__link-label">${n.label}</span></a>`
    )
    .join('');

  const shell = template.replace('${links}', links).trimEnd().replace(/<\/div>$/, '');
  const label = navigation.find((n) => n.id === id)?.label ?? id;
  const context =
    id === 'dashboard'
      ? '<div class="page-context page-context--dashboard"><span class="page-context__indicator">Main dashboard</span></div>'
      : `<div class="page-context"><nav class="page-context__breadcrumb" aria-label="Breadcrumb"><a href="dashboard.html">Dashboard</a><span aria-hidden="true">/</span><span aria-current="page">${label}</span></nav><a class="button page-context__back" href="dashboard.html">← Back to Dashboard</a></div>`;

  if (!mountRegex.test(html) || !html.includes('</main>') || !headingRegex.test(html)) {
    console.warn(`Skipped ${file}: unexpected markup`);
    continue;
  }

  html = html
    .replace('<body', () => `${boot}\n<body`)
    .replace(mountRegex, (match) => `${match}${shell}`)
    .replace('</main>', () => '</main>\n</div>')
    .replace(headingRegex, (match) => `${context}\n${match}`);

  // Note: the boot script above is placed before <body ...>; if you want it inside <body>,
  // match /<body\b[^>]*>/ and append `\n${boot}` after the opening tag.
  writeFileSync(filePath, html);
  console.log(`Updated ${file}`);
}