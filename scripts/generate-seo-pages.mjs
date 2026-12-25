import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATIC = path.join(ROOT, 'static');
const SITE = 'https://mybridging.com';
const ARCHIVE_START = '2026-10-08';

const UGLY = /\[\[|shown below|the figure|the diagram|stem-and-leaf|you must show your working/i;

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function writeFile(rel, contents) {
  const full = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, contents);
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function singaporeDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(now);
}

function dayIndex(date, n) {
  if (n <= 0) return 0;
  let h = 2166136261;
  for (let i = 0; i < date.length; i += 1) {
    h ^= date.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % n;
}

function isDailyFriendlyPrompt(prompt, metadata) {
  if (metadata?.diagram_required === true) return false;
  const text = String(prompt ?? '').trim();
  if (text.length < 18 || text.length > 280) return false;
  if (UGLY.test(text)) return false;
  if (/\([a-c]\)[\s\S]{0,100}\([b-d]\)/i.test(text)) return false;
  const hasMathSyntax =
    /\\\(|\\\[|\\frac|\\sqrt|\\dfrac|[A-Za-z0-9]\^\d|[A-Za-z]\^\{\d+\}/.test(text) || /[=≈]/.test(text);
  const words = text.split(/\s+/).filter(Boolean);
  const looksNormal =
    /^[A-Z“"]/.test(text) &&
    words.length >= 8 &&
    !/[A-Za-z]\^\d/.test(text) &&
    (text.match(/[A-Za-z]/g)?.length ?? 0) > text.length * 0.45;
  return hasMathSyntax || looksNormal;
}

function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function datesBetween(start, endExclusive) {
  const out = [];
  for (let cur = start; cur < endExclusive; cur = addDays(cur, 1)) out.push(cur);
  return out;
}

function yearsOf(cop) {
  return Object.keys(cop || {})
    .map(Number)
    .sort((a, b) => a - b);
}

function latestYear(cop) {
  const years = yearsOf(cop);
  return years.length ? years[years.length - 1] : null;
}

function takeaway(row) {
  const years = yearsOf(row.cop);
  if (years.length < 2) {
    const year = years[0];
    return `${row.institution} ${row.stream || row.course} has a published ${row.aggregate} cut-off of ${row.cop[year]} in ${year}. Lower is more competitive.`;
  }
  const latest = years[years.length - 1];
  const prev = years[years.length - 2];
  const a = row.cop[latest];
  const b = row.cop[prev];
  if (a < b) {
    return `The ${latest} net cut-off is ${a}, tighter than ${b} in ${prev}. A lower number means a more competitive posting score.`;
  }
  if (a > b) {
    return `The ${latest} net cut-off is ${a}, less tight than ${b} in ${prev}. A lower number means a more competitive posting score.`;
  }
  return `The ${latest} net cut-off stayed at ${a}, the same as ${prev}. A lower number means a more competitive posting score.`;
}

function chrome({ title, description, canonical, body, extraHead = '', math = false }) {
  const mathHead = math
    ? `    <link rel="stylesheet" href="/vendor/katex/katex.min.css" />
    <script src="/vendor/katex/katex.min.js" defer></script>
    <script src="/vendor/katex/contrib/auto-render.min.js" defer></script>
    <script defer>
      document.addEventListener('DOMContentLoaded', function () {
        if (window.renderMathInElement) {
          renderMathInElement(document.body, {
            delimiters: [
              { left: '\\\\(', right: '\\\\)', display: false },
              { left: '\\\\[', right: '\\\\]', display: true }
            ]
          });
        }
      });
    </script>`
    : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <script src="/bridging-session.js?v=6"></script>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <script src="/bridging-tab-title.js?v=seo1" defer></script>
    <title>${esc(title)}</title>
    <link rel="icon" href="/favicon.ico?v=8" sizes="32x32" />
    <link rel="icon" type="image/png" href="/favicon.png?v=8" sizes="64x64" />
    <meta name="title" content="${esc(title)}" />
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(canonical)}" />
    <meta name="robots" content="index, follow" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Bridging" />
    <meta property="og:image" content="https://mybridging.com/favicon.png" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${esc(title)}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:ital,wght@1,600&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="/brand/pages.css?v=5" />
    <link rel="stylesheet" href="/brand/seo-pages.css?v=1" />
    ${mathHead}
    ${extraHead}
  </head>
  <body>
    <div class="topbar">
      <div class="wrap">
        <nav class="nav nav-he" aria-label="Primary">
          <a class="nav-brand" href="/" aria-label="Bridging home">
            <img src="/brand/bridging-logo-full.png" alt="bridging" width="184" height="30" />
          </a>
          <div class="nav-links">
            <a href="/higher-education">Higher Education</a>
            <a href="/l1r5-calculator">Calculator</a>
            <a href="/cut-off-points">Cut-off points</a>
            <a href="/pathway-matcher">Pathway matcher</a>
            <a href="/today">Daily question</a>
            <a href="/about">About</a>
            <a class="nav-practice" href="/dashboard">E-Math practice</a>
          </div>
          <div class="nav-auth">
            <a class="nav-cta ghost" href="/login?redirect=${esc(canonical.replace(SITE, ''))}">Sign in</a>
            <a class="nav-cta" href="/signup?redirect=${esc(canonical.replace(SITE, ''))}">Sign up</a>
          </div>
        </nav>
      </div>
    </div>
    <div class="wrap">
      <main>
        ${body}
      </main>
      <footer data-bridging-site-footer></footer>
    </div>
    <script src="/bridging-session.js?v=6" defer></script>
    <script src="/brand/site-chrome.js?v=authfix4" defer></script>
    <script src="/he-auth.js?v=3" defer></script>
  </body>
</html>
`;
}

function yearTable(cop, aggregate) {
  const years = yearsOf(cop);
  const head = years.map((year) => `<th>${year}</th>`).join('');
  const cells = years.map((year) => `<td class="num">${esc(cop[year])}</td>`).join('');
  return `<div class="table-wrap"><table><thead><tr><th>${esc(aggregate)}</th>${head}</tr></thead><tbody><tr><td>Net cut-off</td>${cells}</tr></tbody></table></div>`;
}

function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function relatedArchiveFor(topic) {
  const matched = [];
  const seen = new Set();
  const take = (page) => {
    if (!page || seen.has(page.href) || matched.length >= 10) return;
    seen.add(page.href);
    matched.push(page);
  };
  for (const page of archivePages) {
    if (page.question.topic_id === topic.id || String(page.question.prompt).toLowerCase().includes(topic.name.toLowerCase())) take(page);
  }
  if (matched.length < 5) {
    for (const page of archivePages) {
      if (page.topic && page.topic.category === topic.category) take(page);
    }
  }
  return matched.slice(0, 10);
}

function listLinks(items) {
  return `<ul class="seo-links">${items.map((item) => `<li><a href="${esc(item.href)}">${esc(item.label)}</a></li>`).join('')}</ul>`;
}

function sitemapXml(urls) {
  const body = urls
    .map(
      (url) => `  <url>
    <loc>${esc(url.loc)}</loc>
    <changefreq>${url.changefreq || 'weekly'}</changefreq>
    <priority>${url.priority || '0.7'}</priority>
  </url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

function loadQuestions() {
  const snap = path.join(ROOT, 'content/export/daily-questions.json');
  if (fs.existsSync(snap)) {
    const raw = JSON.parse(fs.readFileSync(snap, 'utf8'));
    return Array.isArray(raw) ? raw : raw.data || [];
  }
  return readJson('content/export/supabase-seed/questions-prod.json');
}

function usableDaily(questions) {
  return questions
    .filter((row) => row.prompt && row.model_answer)
    .slice()
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .filter((row) => isDailyFriendlyPrompt(String(row.prompt ?? ''), row.metadata));
}

function promptSlug(prompt) {
  return slugify(String(prompt).replace(/\\\(|\\\)|\\\[|\\\]/g, ' ')).split('-').filter(Boolean).slice(0, 6).join('-') || 'question';
}

function methodMarks(steps) {
  return steps.map((step, i) => {
    const mark = i === steps.length - 1 ? 'A1' : 'M1';
    return `<li><span class="mark">${mark}</span> ${esc(step)}</li>`;
  });
}

const FALLBACK_WORKED = {
  Vectors: [
    {
      question: 'The vector a is (3, 4). Find the magnitude of a.',
      steps: ['Use |a| = sqrt(x^2 + y^2)', '|a| = sqrt(9 + 16) = sqrt(25)', '|a| = 5'],
      answer: '5',
    },
    {
      question: 'a = (2, -1) and b = (5, 3). Find a + b.',
      steps: ['Add the x-components: 2 + 5 = 7', 'Add the y-components: -1 + 3 = 2', 'a + b = (7, 2)'],
      answer: '(7, 2)',
    },
    {
      question: 'a = (4, 1). Find 3a.',
      steps: ['Multiply each component by 3', '3 x 4 = 12 and 3 x 1 = 3', '3a = (12, 3)'],
      answer: '(12, 3)',
    },
  ],
};

const cutoff = readJson('static/data/higher-ed-cutoffs.json');
const topics = readJson('content/export/supabase-seed/topics.json');
const notes = readJson('content/export/supabase-seed/notes-public.json');
const questions = loadQuestions();
const dailyBank = usableDaily(questions);
const today = singaporeDate();
const todayPick = dailyBank[dayIndex(today, dailyBank.length)];

const jcRows = cutoff.courses.filter((row) => row.kind === 'jc');
const polyRows = cutoff.courses.filter((row) => row.kind === 'poly');
const polyNames = [...new Set(polyRows.map((row) => row.institution))];

const jcPages = jcRows.map((row) => {
  const stream = row.stream || row.course;
  const slug = `${slugify(row.institution)}-${slugify(stream)}`;
  return { row, stream, slug, href: `/higher-education/jc/${slug}` };
});

const polyPages = polyNames.map((name) => ({
  name,
  slug: slugify(name),
  href: `/higher-education/poly/${slugify(name)}`,
  rows: polyRows.filter((row) => row.institution === name),
}));

const sharedMap = new Map();
for (const row of polyRows) {
  const key = row.course.trim().toLowerCase();
  if (!sharedMap.has(key)) sharedMap.set(key, []);
  sharedMap.get(key).push(row);
}
const sharedPages = [...sharedMap.entries()]
  .filter(([, rows]) => new Set(rows.map((row) => row.institution)).size >= 2)
  .map(([, rows]) => {
    const name = rows[0].course;
    const slug = slugify(name);
    return { name, slug, href: `/higher-education/poly/course/${slug}`, rows };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const topicPages = topics
  .slice()
  .sort((a, b) => a.code.localeCompare(b.code))
  .map((topic) => ({
    ...topic,
    slug: slugify(topic.name),
    href: `/e-math/k310/${slugify(topic.name)}`,
    notes: notes.filter((note) => note.topic_id === topic.id).sort((a, b) => a.order_index - b.order_index),
  }));

const archiveDates = datesBetween(ARCHIVE_START, today);
const archivePages = archiveDates.map((date) => {
  const question = dailyBank[dayIndex(date, dailyBank.length)];
  const topic = topics.find((item) => item.id === question.topic_id);
  const slug = `${date}-${promptSlug(question.prompt)}`;
  return {
    date,
    question,
    topic,
    slug,
    href: `/questions/${slug}`,
  };
});

for (const page of jcPages) {
  const { row, stream, slug } = page;
  const calc = row.aggregate === 'L1R4' ? '/l1r4-calculator' : '/l1r5-calculator';
  const calcLabel = row.aggregate === 'L1R4' ? 'L1R4 calculator' : 'L1R5 calculator';
  const title = `${row.institution} ${stream} Cut-off Points | Bridging`;
  const description = `${row.institution} ${stream} JAE ${row.aggregate} cut-off points from 2014 to 2026, with the latest net posting score.`;
  const body = `
        <section class="hero">
          <span class="eyebrow">JC and MI cut-off points</span>
          <h1>${esc(row.institution)} <em>${esc(stream)}</em></h1>
          <p class="lede">${esc(description)} Lower is more competitive.</p>
          <p class="related-links"><a href="${calc}">${calcLabel}</a> · <a href="/jc-cut-off-points">All JC cut-off points</a> · <a href="/higher-education/l1r4-2028-jc-admission">L1R4 from 2028</a></p>
        </section>
        <section class="panel">
          <span class="overline">Trend</span>
          <h2 class="panel-title">Year by year ${esc(row.aggregate)}</h2>
          <p class="panel-sub">${esc(takeaway(row))}</p>
          ${yearTable(row.cop, row.aggregate)}
        </section>
        <p class="disclaimer">Bridging is not affiliated with MOE or ${esc(row.institution)}. Figures are historical JAE net aggregates and do not guarantee admission.</p>`;
  writeFile(
    `static/higher-education/jc/${slug}/index.html`,
    chrome({ title, description, canonical: `${SITE}${page.href}`, body })
  );
}

for (const page of polyPages) {
  const title = `${page.name} Cut-off Points 2026 | Bridging`;
  const description = `${page.name} JAE ELR2B2 cut-off points for current courses, with year by year history where published.`;
  const rows = page.rows
    .slice()
    .sort((a, b) => a.course.localeCompare(b.course))
    .map((row) => {
      const latest = latestYear(row.cop);
      const shared = sharedPages.find((item) => item.name.toLowerCase() === row.course.toLowerCase());
      const name = shared ? `<a href="${shared.href}">${esc(row.course)}</a>` : esc(row.course);
      return `<tr><td>${name}</td><td>${esc(row.code)}</td><td>${esc(row.aggregate)}</td><td class="num">${latest ? esc(row.cop[latest]) : ''}</td></tr>`;
    })
    .join('');
  const histories = page.rows
    .slice()
    .sort((a, b) => a.course.localeCompare(b.course))
    .map(
      (row) => `<section class="panel"><h2 class="panel-title">${esc(row.course)}</h2><p class="panel-sub">${esc(row.code)} · ${esc(row.aggregate)}</p>${yearTable(row.cop, row.aggregate)}</section>`
    )
    .join('\n');
  const body = `
        <section class="hero">
          <span class="eyebrow">Polytechnic cut-off points</span>
          <h1>${esc(page.name)} <em>courses</em></h1>
          <p class="lede">${esc(description)} Lower is more competitive.</p>
          <p class="related-links"><a href="/elr2b2-calculator">ELR2B2 calculator</a> · <a href="/poly-cut-off-points">All polytechnic cut-off points</a> · <a href="/higher-education/elmab3-pfp-calculator">ELMAB3 and PFP</a></p>
        </section>
        <section class="panel">
          <span class="overline">2026 courses</span>
          <h2 class="panel-title">Current ${esc(page.name)} list</h2>
          <div class="table-wrap"><table><thead><tr><th>Course</th><th>Code</th><th>ELR2B2</th><th>Latest</th></tr></thead><tbody>${rows}</tbody></table></div>
        </section>
        ${histories}
        <p class="disclaimer">Bridging is not affiliated with MOE or ${esc(page.name)}. Figures are historical JAE net aggregates and do not guarantee admission.</p>`;
  writeFile(
    `static/higher-education/poly/${page.slug}/index.html`,
    chrome({ title, description, canonical: `${SITE}${page.href}`, body })
  );
}

for (const page of sharedPages) {
  const title = `${page.name} Cut-off Points Across Polytechnics | Bridging`;
  const description = `Compare ${page.name} JAE ELR2B2 cut-off points across the polytechnics that offer it.`;
  const rows = page.rows
    .slice()
    .sort((a, b) => a.institution.localeCompare(b.institution))
    .map((row) => {
      const latest = latestYear(row.cop);
      const poly = polyPages.find((item) => item.name === row.institution);
      return `<tr><td><a href="${poly.href}">${esc(row.institution)}</a></td><td>${esc(row.code)}</td><td>${esc(row.aggregate)}</td><td class="num">${latest ? esc(row.cop[latest]) : ''}</td></tr>`;
    })
    .join('');
  const histories = page.rows
    .map(
      (row) => `<section class="panel"><h2 class="panel-title">${esc(row.institution)}</h2><p class="panel-sub">${esc(row.code)} · ${esc(row.aggregate)}</p>${yearTable(row.cop, row.aggregate)}</section>`
    )
    .join('\n');
  const body = `
        <section class="hero">
          <span class="eyebrow">Shared polytechnic course</span>
          <h1>${esc(page.name)}</h1>
          <p class="lede">${esc(description)} Lower is more competitive.</p>
          <p class="related-links"><a href="/elr2b2-calculator">ELR2B2 calculator</a> · <a href="/poly-cut-off-points">Polytechnic cut-off points</a></p>
        </section>
        <section class="panel">
          <div class="table-wrap"><table><thead><tr><th>Polytechnic</th><th>Code</th><th>ELR2B2</th><th>Latest</th></tr></thead><tbody>${rows}</tbody></table></div>
        </section>
        ${histories}
        <p class="disclaimer">Course names are grouped across polytechnics for comparison. Confirm the latest intake rules with each polytechnic and MOE.</p>`;
  writeFile(
    `static/higher-education/poly/course/${page.slug}/index.html`,
    chrome({ title, description, canonical: `${SITE}${page.href}`, body })
  );
}

writeFile(
  'static/higher-education/l1r4-2028-jc-admission/index.html',
  chrome({
    title: 'L1R4 from 2028 for JC Admission | Bridging',
    description: 'Plain English guide to L1R4 junior college admission from 2028, with a worked example and the Bridging L1R4 calculator.',
    canonical: `${SITE}/higher-education/l1r4-2028-jc-admission`,
    body: `
        <section class="hero">
          <span class="eyebrow">JC posting from 2028</span>
          <h1>L1R4 for JC admission from <em>2028</em></h1>
          <p class="lede">From 2028, junior college posting uses L1R4. Millennia Institute also uses L1R4. Current JAE still uses L1R5 for JC and L1R4 for MI.</p>
          <p class="related-links"><a href="/l1r4-calculator">Open the L1R4 calculator</a> · <a href="/jc-cut-off-points">JC cut-off points</a></p>
        </section>
        <section class="panel">
          <h2 class="panel-title">How L1R4 is counted</h2>
          <p>L1R4 adds G3 English, a humanities subject, a mathematics or science subject, and two other eligible subjects. The net score after bonus points needs to be 16 or better for JC, and 20 or better for MI. CCA, Higher Mother Tongue, and affiliation bonus points are capped.</p>
        </section>
        <section class="panel">
          <h2 class="panel-title">Worked example</h2>
          <p>A student has G3 English 2, humanities 2, Additional Mathematics 2, Mathematics 3, and another eligible subject at 3. The raw L1R4 is 2 + 2 + 2 + 3 + 3 = 12. After 2 bonus points the net score is 10. Use the calculator with your own grades rather than this sample.</p>
          <p class="related-links"><a class="btn" href="/l1r4-calculator">Calculate my L1R4</a></p>
        </section>
        <p class="disclaimer">This explainer follows the published 2028 posting outline used by the Bridging calculator. Confirm the latest rules in the MOE JAE booklet.</p>`,
  })
);

writeFile(
  'static/higher-education/elmab3-pfp-calculator/index.html',
  chrome({
    title: 'ELMAB3 and PFP Calculator Guide | Bridging',
    description: 'Plain English guide to ELMAB3 for the Polytechnic Foundation Programme, with a worked example and the Bridging aggregate calculator.',
    canonical: `${SITE}/higher-education/elmab3-pfp-calculator`,
    body: `
        <section class="hero">
          <span class="eyebrow">PFP and ELMAB3</span>
          <h1>ELMAB3 for <em>PFP</em></h1>
          <p class="lede">ELMAB3 is the G2 aggregate used for the Polytechnic Foundation Programme. It also appears in later Higher Nitec posting notes. Lower is more competitive.</p>
          <p class="related-links"><a href="/l1r5-calculator">Open the aggregate calculator</a> · <a href="/pathway-matcher">Pathway matcher</a></p>
        </section>
        <section class="panel">
          <h2 class="panel-title">How ELMAB3 is counted</h2>
          <p>ELMAB3 uses English, Mathematics, and three other best subjects on the G2 grade scale. G1 grades are not used. The Bridging calculator shows ELMAB3 beside the current JAE aggregates so you can compare PFP with polytechnic and ITE options.</p>
        </section>
        <section class="panel">
          <h2 class="panel-title">Worked example</h2>
          <p>A student has G2 English 2, Mathematics 2, and three other G2 subjects at 3. ELMAB3 is 2 + 2 + 3 + 3 + 3 = 13. Enter the same grades in the calculator to see ELMAB3 next to L1R5, ELR2B2, and ITE scores.</p>
          <p class="related-links"><a class="btn" href="/l1r5-calculator">Calculate my ELMAB3</a></p>
        </section>
        <p class="disclaimer">This explainer follows the ELMAB3 rules used by the Bridging calculator. Confirm PFP eligibility with MOE and the polytechnics.</p>`,
  })
);

for (const topic of topicPages) {
  const examples = [];
  for (const note of topic.notes) {
    for (const example of note.worked_examples || []) examples.push({ note, example });
  }
  while (examples.length < 3) {
    const extra = questions.find((q) => q.topic_id === topic.id && q.explanation && !examples.some((item) => item.example.question === q.prompt));
    if (!extra) break;
    examples.push({
      note: { subtopic_name: topic.name },
      example: { question: extra.prompt, steps: [extra.explanation], answer: extra.model_answer },
    });
  }
  for (const extra of FALLBACK_WORKED[topic.name] || []) {
    if (examples.length >= 3) break;
    if (examples.some((item) => item.example.question === extra.question)) continue;
    examples.push({ note: { subtopic_name: topic.name }, example: extra });
  }
  const three = examples.slice(0, 3);
  const ao3 = topic.notes[0]?.common_mistakes?.[0] || {
    mistake: `Students mix up the main ${topic.name} method with a nearby topic.`,
    fix: `Name the given information first, then choose the ${topic.name} formula that matches it.`,
  };
  const relatedArchive = relatedArchiveFor(topic);
  const notesHtml = topic.notes
    .map((note) => {
      const concepts = (note.key_concepts || []).map((item) => `<li>${esc(item)}</li>`).join('');
      const formulas = (note.formulas || [])
        .map((item) => `<li><strong>${esc(item.label)}</strong>: ${esc(item.expression)}${item.note ? ` (${esc(item.note)})` : ''}</li>`)
        .join('');
      return `<section class="panel"><h2 class="panel-title">${esc(note.subtopic_name)}</h2><p>${esc(note.summary)}</p><ul>${concepts}</ul>${formulas ? `<ul>${formulas}</ul>` : ''}</section>`;
    })
    .join('\n');
  const worked = three
    .map((item, idx) => {
      const steps = item.example.steps || [];
      return `<section class="panel"><span class="overline">Worked solution ${idx + 1}</span><h2 class="panel-title">${esc(item.example.question)}</h2><ol class="worked">${methodMarks(steps).join('')}</ol><p><strong>Answer:</strong> ${esc(item.example.answer)}</p></section>`;
    })
    .join('\n');
  const title = `${topic.name} Notes & Worked Examples | SEC G3 Math (K310) & O-Level 4052`;
  const description = `${topic.name} notes and worked examples for SEC G3 Mathematics K310 and O-Level E-Math 4052.`;
  const body = `
        <section class="hero">
          <span class="eyebrow">SEC G3 Mathematics K310 and O-Level 4052</span>
          <h1>${esc(topic.name)} notes and <em>worked examples</em></h1>
          <p class="lede">${esc(topic.description)} These notes follow the current Bridging ${esc(topic.name)} bank for 4052 and the 2027 K310 transition.</p>
          <p class="related-links"><a href="/today">Try today's question</a> · <a href="/e-math/k310">More K310 topics</a></p>
        </section>
        ${notesHtml}
        ${worked}
        <section class="panel">
          <span class="overline">AO3 reasoning</span>
          <h2 class="panel-title">Explain the mistake</h2>
          <p>A student writes: ${esc(ao3.mistake)}</p>
          <p>The better reasoning is: ${esc(ao3.fix)}</p>
        </section>
        <section class="panel">
          <span class="overline">Daily practice</span>
          <h2 class="panel-title">Try today's question</h2>
          <p>Open the daily E-Math question, submit an answer, and keep the streak going.</p>
          <p class="related-links"><a class="btn" href="/today">Open today's question</a></p>
        </section>
        <section class="panel">
          <h2 class="panel-title">Past daily questions</h2>
          ${relatedArchive.length ? listLinks(relatedArchive.map((page) => ({ href: page.href, label: `${page.date}: ${oneLine(page.question.prompt)}` }))) : '<p>More archived questions will appear here as daily practice continues.</p>'}
        </section>`;
  writeFile(
    `static/e-math/k310/${topic.slug}/index.html`,
    chrome({ title, description, canonical: `${SITE}${topic.href}`, body, math: true })
  );
}

writeFile(
  'static/e-math/k310/index.html',
  chrome({
    title: 'SEC G3 Math K310 and O-Level 4052 Topic Notes | Bridging',
    description: 'Topic notes and worked examples for SEC G3 Mathematics K310 and O-Level E-Math 4052.',
    canonical: `${SITE}/e-math/k310`,
    body: `
        <section class="hero">
          <span class="eyebrow">E-Math topics</span>
          <h1>K310 and 4052 <em>topic notes</em></h1>
          <p class="lede">Seventeen topic pages with notes, worked solutions, and a daily question callout.</p>
        </section>
        <section class="panel">${listLinks(topicPages.map((topic) => ({ href: topic.href, label: topic.name })))}</section>`,
  })
);

for (const page of archivePages) {
  const topicHref = page.topic ? `/e-math/k310/${slugify(page.topic.name)}` : '/today';
  const title = `${page.date} Daily E-Math Question | Bridging`;
  const description = `Archived O-Level E-Math daily question from ${page.date}, with the answer and working.`;
  const body = `
        <section class="hero">
          <span class="eyebrow">Daily question archive · ${esc(page.date)}</span>
          <h1>Past E-Math <em>question</em></h1>
          <p class="lede">${esc(page.topic ? page.topic.name : 'E-Math')} · ${esc(page.question.difficulty || 'Practice')}</p>
          <p class="related-links"><a href="${topicHref}">${esc(page.topic ? page.topic.name + ' notes' : 'Topic notes')}</a> · <a href="/today">Today's question</a></p>
        </section>
        <section class="panel">
          <span class="overline">Question</span>
          <p class="prompt">${esc(page.question.prompt)}</p>
          <details>
            <summary>Show a hint</summary>
            <p>Start from the given values and write the first equation or diagram step before calculating.</p>
          </details>
        </section>
        <section class="panel">
          <span class="overline">Answer and working</span>
          <p><strong>Answer:</strong> ${esc(page.question.model_answer)}</p>
          <p>${esc(page.question.explanation || 'Use the topic notes to reconstruct each working step.')}</p>
        </section>`;
  writeFile(
    `static/questions/${page.slug}/index.html`,
    chrome({ title, description, canonical: `${SITE}${page.href}`, body, math: true })
  );
}

const existingUrls = [
  { loc: `${SITE}/`, priority: '1.0' },
  { loc: `${SITE}/about`, changefreq: 'monthly', priority: '0.7' },
  { loc: `${SITE}/l1r5-calculator`, priority: '0.95' },
  { loc: `${SITE}/l1r4-calculator`, priority: '0.9' },
  { loc: `${SITE}/elr2b2-calculator`, priority: '0.9' },
  { loc: `${SITE}/higher-education`, priority: '0.9' },
  { loc: `${SITE}/cut-off-points`, priority: '0.9' },
  { loc: `${SITE}/jc-cut-off-points`, priority: '0.9' },
  { loc: `${SITE}/poly-cut-off-points`, priority: '0.85' },
  { loc: `${SITE}/ite-cut-off-points`, priority: '0.85' },
  { loc: `${SITE}/pathway-matcher`, priority: '0.9' },
  { loc: `${SITE}/today`, changefreq: 'daily', priority: '0.8' },
  { loc: `${SITE}/privacy`, changefreq: 'yearly', priority: '0.3' },
  { loc: `${SITE}/terms`, changefreq: 'yearly', priority: '0.3' },
];

writeFile(
  'static/sitemap-pages.xml',
  sitemapXml(existingUrls)
);
writeFile(
  'static/sitemap-higher-education.xml',
  sitemapXml([
    { loc: `${SITE}/higher-education/l1r4-2028-jc-admission`, priority: '0.8' },
    { loc: `${SITE}/higher-education/elmab3-pfp-calculator`, priority: '0.8' },
    ...jcPages.map((page) => ({ loc: `${SITE}${page.href}`, priority: '0.75' })),
    ...polyPages.map((page) => ({ loc: `${SITE}${page.href}`, priority: '0.75' })),
    ...sharedPages.map((page) => ({ loc: `${SITE}${page.href}`, priority: '0.7' })),
  ])
);
writeFile(
  'static/sitemap-e-math.xml',
  sitemapXml([
    { loc: `${SITE}/e-math/k310`, priority: '0.8' },
    ...topicPages.map((topic) => ({ loc: `${SITE}${topic.href}`, priority: '0.75' })),
  ])
);
writeFile(
  'static/sitemap-questions.xml',
  sitemapXml(archivePages.map((page) => ({ loc: `${SITE}${page.href}`, changefreq: 'monthly', priority: '0.55' })))
);
writeFile(
  'static/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>${SITE}/sitemap-pages.xml</loc></sitemap>
  <sitemap><loc>${SITE}/sitemap-higher-education.xml</loc></sitemap>
  <sitemap><loc>${SITE}/sitemap-e-math.xml</loc></sitemap>
  <sitemap><loc>${SITE}/sitemap-questions.xml</loc></sitemap>
</sitemapindex>
`
);

writeFile(
  'static/data/seo-hub-links.json',
  JSON.stringify(
    {
      jc: jcPages.map((page) => ({ href: page.href, label: `${page.row.institution} ${page.stream}` })),
      poly: polyPages.map((page) => ({ href: page.href, label: page.name })),
      shared: sharedPages.map((page) => ({
        href: page.href,
        label: page.name.replace(/\bAi\b/g, 'AI').replace(/\bIct\b/g, 'ICT').replace(/\bWith\b/g, 'with'),
      })),
    },
    null,
    2
  )
);

console.log(
  JSON.stringify(
    {
      jc: jcPages.length,
      poly: polyPages.length,
      shared: sharedPages.length,
      topics: topicPages.length,
      archive: archivePages.length,
      dailyUsable: dailyBank.length,
      todayPick: todayPick ? { id: todayPick.id, prompt: todayPick.prompt } : null,
    },
    null,
    2
  )
);
