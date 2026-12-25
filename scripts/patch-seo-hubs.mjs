import fs from 'fs';

const links = JSON.parse(fs.readFileSync('static/data/seo-hub-links.json', 'utf8'));
const cutoff = JSON.parse(fs.readFileSync('static/data/higher-ed-cutoffs.json', 'utf8'));
const iteSchools = [...new Set(cutoff.courses.filter((row) => row.kind === 'ite').map((row) => row.institution))].sort();

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function prettyCourse(name) {
  return String(name ?? '')
    .replace(/\bAi\b/g, 'AI')
    .replace(/\bIct\b/g, 'ICT')
    .replace(/\bWith\b/g, 'with');
}

function jcSchool(label) {
  return label
    .replace(/ Arts \/ L1R4$/, '')
    .replace(/ Science \/ L1R4$/, '')
    .replace(/ Arts$/, '')
    .replace(/ Science$/, '')
    .replace(/ IB$/, '');
}

function jcStream(label, school) {
  const rest = label.slice(school.length).trim();
  if (rest === 'Arts / L1R4') return 'Arts';
  if (rest === 'Science / L1R4') return 'Science';
  return rest;
}

function groupJc(items) {
  const groups = [];
  const map = new Map();
  for (const item of items) {
    const school = jcSchool(item.label);
    if (!map.has(school)) {
      const group = { school, streams: [] };
      map.set(school, group);
      groups.push(group);
    }
    map.get(school).streams.push({ href: item.href, label: jcStream(item.label, school) });
  }
  return groups;
}

function jcSchoolsHtml(items) {
  return `<div class="hub-schools">${groupJc(items)
    .map(
      (group) =>
        `<div class="hub-school"><p class="hub-school-name">${esc(group.school)}</p><div class="hub-chips">${group.streams
          .map((stream) => `<a href="${esc(stream.href)}">${esc(stream.label)}</a>`)
          .join('')}</div></div>`
    )
    .join('')}</div>`;
}

function polyCardsHtml(items) {
  return `<div class="hub-cards">${items
    .map(
      (item) =>
        `<a class="hub-card" href="${esc(item.href)}"><span class="hub-card-kicker">Polytechnic</span><span class="hub-card-name">${esc(item.label)}</span></a>`
    )
    .join('')}</div>`;
}

function sharedCoursesHtml(items) {
  return `<div class="hub-chips hub-chips-grid">${items
    .map((item) => `<a href="${esc(item.href)}">${esc(prettyCourse(item.label))}</a>`)
    .join('')}</div>`;
}

function iteSchoolsHtml() {
  return `<div class="hub-cards hub-cards-ite">${iteSchools
    .map((name) => `<div class="hub-card hub-card-static"><span class="hub-card-kicker">ITE</span><span class="hub-card-name">${esc(name)}</span></div>`)
    .join('')}</div>`;
}

function upsert(file, html) {
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes('id="seo-hub-links"')) {
    source = source.replace(/\s*<section class="panel" id="seo-hub-links">[\s\S]*?<\/section>/, `\n${html}`);
  } else {
    source = source.replace('<p class="disclaimer">', `${html}\n        <p class="disclaimer">`);
  }
  source = source.replace(/\/brand\/seo-pages\.css\?v=\d+/, '/brand/seo-pages.css?v=2');
  if (!source.includes('/brand/seo-pages.css')) {
    source = source.replace('</head>', '    <link rel="stylesheet" href="/brand/seo-pages.css?v=2" />\n  </head>');
  }
  fs.writeFileSync(file, source);
}

upsert(
  'static/higher-education/index.html',
  `        <section class="panel" id="seo-hub-links">
          <span class="overline">School and course pages</span>
          <h2 class="panel-title">JAE pages by school and course</h2>
          <p class="panel-sub">Open a JC or MI stream, a polytechnic, or a course offered at more than one polytechnic.</p>
          <p class="related-links"><a href="/higher-education/l1r4-2028-jc-admission">L1R4 from 2028</a> · <a href="/higher-education/elmab3-pfp-calculator">ELMAB3 and PFP</a> · <a href="/e-math/k310">K310 topic notes</a></p>
          <h3 class="hub-subhead">JC and MI streams</h3>
          ${jcSchoolsHtml(links.jc)}
          <h3 class="hub-subhead">Polytechnics</h3>
          ${polyCardsHtml(links.poly)}
          <h3 class="hub-subhead">Shared courses</h3>
          ${sharedCoursesHtml(links.shared)}
        </section>`
);

upsert(
  'static/jc-cut-off-points/index.html',
  `        <section class="panel" id="seo-hub-links">
          <span class="overline">School streams</span>
          <h2 class="panel-title">JC and MI cut-off pages</h2>
          <p class="panel-sub">Each school has its Arts, Science, or IB posting page.</p>
          ${jcSchoolsHtml(links.jc)}
        </section>`
);

upsert(
  'static/poly-cut-off-points/index.html',
  `        <section class="panel" id="seo-hub-links">
          <span class="overline">Polytechnics and shared courses</span>
          <h2 class="panel-title">Polytechnic cut-off pages</h2>
          <p class="panel-sub">Open a polytechnic for every course, or a shared course to compare the same diploma across schools.</p>
          ${polyCardsHtml(links.poly)}
          <h3 class="hub-subhead">Shared courses</h3>
          ${sharedCoursesHtml(links.shared)}
        </section>`
);

upsert(
  'static/ite-cut-off-points/index.html',
  `        <section class="panel" id="seo-hub-links">
          <span class="overline">ITE colleges and related pages</span>
          <h2 class="panel-title">ITE cut-off pages</h2>
          <p class="panel-sub">Higher Nitec scores sit with the JC and polytechnic posting pages. Use ELMAB3 if you are checking the Polytechnic Foundation Programme.</p>
          <p class="related-links"><a href="/higher-education/elmab3-pfp-calculator">ELMAB3 and PFP</a> · <a href="/jc-cut-off-points">JC cut-off points</a> · <a href="/poly-cut-off-points">Polytechnic cut-off points</a></p>
          ${iteSchoolsHtml()}
          <h3 class="hub-subhead">Polytechnics</h3>
          ${polyCardsHtml(links.poly)}
        </section>`
);

console.log('hubs updated');
