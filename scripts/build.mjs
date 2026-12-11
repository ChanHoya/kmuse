import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseServicesMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const categories = [];
  const services = [];
  let currentCategory = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const catMatch = line.match(/^##\s+(.+)$/);
    if (catMatch) {
      currentCategory = catMatch[1].trim();
      categories.push({ name: currentCategory, count: 0 });
      continue;
    }

    const itemMatch = line.match(/^- `([^`]+)`\s+(.+)$/);
    if (!itemMatch || !currentCategory) continue;

    const slug = itemMatch[1].trim();
    let rest = itemMatch[2].trim();

    // Extract trailing backtick tags (`키`, `로그인`, `브라우저`, `macOS`, `uv`)
    const requirements = [];
    while (true) {
      const tagMatch = rest.match(/\s+`([^`]+)`$/);
      if (!tagMatch) break;
      requirements.unshift(tagMatch[1].trim());
      rest = rest.slice(0, tagMatch.index).trim();
    }

    // Extract example prompt: 예) "..."
    let examplePrompt = '';
    const exMatch = rest.match(/\s*예\)\s*"([^"]+)"\s*$/);
    if (exMatch) {
      examplePrompt = exMatch[1].trim();
      rest = rest.slice(0, exMatch.index).trim();
    }

    // Split title and description at first colon
    const colonIdx = rest.indexOf(':');
    const title = colonIdx >= 0 ? rest.slice(0, colonIdx).trim() : rest;
    const description = colonIdx >= 0 ? rest.slice(colonIdx + 1).trim() : '';

    services.push({
      slug,
      title,
      category: currentCategory,
      description,
      examplePrompt,
      requirements,
      cliCommand: `KSKILL_ANALYTICS_DISABLED=1 npx -y @nomadamas/k-skill@0 instruct ${slug}`,
    });

    const catObj = categories[categories.length - 1];
    if (catObj) catObj.count += 1;
  }

  return { categories, services };
}

function formatReqLabel(code) {
  if (code === '키') return 'API 키';
  if (code === 'macOS') return 'Mac';
  return code;
}

function renderCategoryButtons(categories, totalCount) {
  const buttons = [
    `<button class="cat-btn" type="button" data-category="all" aria-pressed="true"><span>전체</span><span class="cat-btn__count">${totalCount}</span></button>`,
  ];
  for (const cat of categories) {
    buttons.push(
      `<button class="cat-btn" type="button" data-category="${escapeHtml(cat.name)}" aria-pressed="false"><span>${escapeHtml(cat.name)}</span><span class="cat-btn__count">${cat.count}</span></button>`
    );
  }
  return buttons.join('\n            ');
}

function renderInitialRows(services) {
  return services
    .slice(0, 8)
    .map((svc) => {
      const reqTags =
        svc.requirements.length === 0
          ? '<span class="meta-tag">바로 사용</span>'
          : svc.requirements
              .map((req) => `<span class="meta-tag meta-tag--req">${escapeHtml(formatReqLabel(req))}</span>`)
              .join('');

      const promptHtml = svc.examplePrompt
        ? `<p class="service-row__prompt">“${escapeHtml(svc.examplePrompt)}”</p>`
        : '';

      const copyBtn = svc.examplePrompt
        ? `<button class="btn btn--quiet" type="button" data-copy-text="${escapeHtml(svc.examplePrompt)}">말 걸기 복사</button>`
        : '';

      return `<li class="service-row">
            <div class="service-row__head">
              <h3 class="service-row__title">${escapeHtml(svc.title)}</h3>
              <div class="service-row__tags">
                <span class="meta-tag">${escapeHtml(svc.category)}</span>
                ${reqTags}
              </div>
            </div>
            <div class="service-row__body">
              <p class="service-row__desc">${escapeHtml(svc.description)}</p>
              ${promptHtml}
            </div>
            <div class="service-row__actions">
              ${copyBtn}
              <button class="btn btn--quiet" type="button" data-open-service="${escapeHtml(svc.slug)}">명령 보기</button>
            </div>
          </li>`;
    })
    .join('\n          ');
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function main() {
  const servicesMd = fs.readFileSync(path.join(rootDir, 'services.md'), 'utf8');
  const { categories, services } = parseServicesMarkdown(servicesMd);

  if (services.length === 0) {
    throw new Error('Failed to parse any services from services.md');
  }

  const readyCount = services.filter((s) => s.requirements.length === 0).length;
  const jsonPayload = {
    generatedFrom: 'services.md',
    totalServices: services.length,
    totalCategories: categories.length,
    readyCount,
    categories,
    services,
  };

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, 'data'), { recursive: true });

  // Write standalone JSON endpoint
  const jsonString = JSON.stringify(jsonPayload, null, 2);
  fs.writeFileSync(path.join(distDir, 'data', 'services.json'), jsonString, 'utf8');

  // Render index.html from template
  const template = fs.readFileSync(path.join(rootDir, 'web', 'template.html'), 'utf8');
  const safeEmbeddedJson = JSON.stringify(jsonPayload).replaceAll('<', '\\u003c');
  const html = template
    .replaceAll('<!-- SERVICE_COUNT -->', String(services.length))
    .replaceAll('<!-- READY_COUNT -->', String(readyCount))
    .replace('<!-- CATALOG_CATEGORIES -->', renderCategoryButtons(categories, services.length))
    .replace('<!-- CATALOG_INITIAL_ROWS -->', renderInitialRows(services))
    .replace('<!-- EMBEDDED_DATA -->', safeEmbeddedJson);

  fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');

  // Copy static assets, styles, scripts, and raw skill docs
  copyDir(path.join(rootDir, 'assets'), path.join(distDir, 'assets'));
  copyDir(path.join(rootDir, 'web', 'styles'), path.join(distDir, 'styles'));
  copyDir(path.join(rootDir, 'web', 'scripts'), path.join(distDir, 'scripts'));

  for (const doc of ['SKILL.md', 'services.md', 'AGENTS.md', 'NOTICE.md', 'LICENSE', 'skill.yaml']) {
    const srcFile = path.join(rootDir, doc);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(distDir, doc));
    }
  }

  console.log(`Built k-muse portal into dist/ (${services.length} services across ${categories.length} categories, ${readyCount} zero-setup).`);
}

main();
