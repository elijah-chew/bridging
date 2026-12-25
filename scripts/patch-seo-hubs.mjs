import fs from 'fs';

const links = JSON.parse(fs.readFileSync('static/data/seo-hub-links.json', 'utf8'));

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function list(items) {
  return `<ul class="seo-links">${items.map((item) => `<li><a href="${esc(item.href)}">${esc(item.label)}</a></li>`).join('')}</ul>`;
}

function insert(file, html) {
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes('id="seo-hub-links"')) return;
  source = source.replace('<p class="disclaimer">', `${html}\n        <p class="disclaimer">`);
  if (!source.includes('/brand/seo-pages.css')) {
    source = source.replace('</head>', '    <link rel="stylesheet" href="/brand/seo-pages.css?v=1" />\n  </head>');
  }
  fs.writeFileSync(file, source);
}

insert(
  'static/higher-education/index.html',
  `        <section class="panel" id="seo-hub-links"><span class="overline">School and course pages</span><h2 class="panel-title">JAE pages by school and course</h2><p class="panel-sub">Open a JC or MI stream, a polytechnic, or a course offered at more than one polytechnic. The L1R4 and ELMAB3 explainers sit beside the calculators.</p><p class="related-links"><a href="/higher-education/l1r4-2028-jc-admission">L1R4 from 2028</a> · <a href="/higher-education/elmab3-pfp-calculator">ELMAB3 and PFP</a> · <a href="/e-math/k310">K310 topic notes</a></p>${list(links.jc.slice(0, 8))}${list(links.poly)}${list(links.shared.slice(0, 12))}</section>`
);
insert(
  'static/jc-cut-off-points/index.html',
  `        <section class="panel" id="seo-hub-links"><span class="overline">School streams</span><h2 class="panel-title">JC and MI cut-off pages</h2>${list(links.jc)}</section>`
);
insert(
  'static/poly-cut-off-points/index.html',
  `        <section class="panel" id="seo-hub-links"><span class="overline">Polytechnics and shared courses</span><h2 class="panel-title">Polytechnic cut-off pages</h2>${list(links.poly)}${list(links.shared)}</section>`
);

console.log('hubs updated');
