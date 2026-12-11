const dataEl = document.getElementById('kmuse-data');
const payload = dataEl ? JSON.parse(dataEl.textContent || '{}') : { services: [], categories: [] };
const allServices = Array.isArray(payload.services) ? payload.services : [];

const state = {
  query: '',
  category: 'all',
  req: 'all',
  page: 1,
  pageSize: 8,
  showAll: false,
};

const announcer = document.getElementById('live-announcer');

function announce(message) {
  if (!announcer) return;
  announcer.textContent = '';
  requestAnimationFrame(() => {
    announcer.textContent = message;
  });
}

async function copyText(text, button) {
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {
    ok = false;
  }

  if (!ok) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
  }

  if (ok && button) {
    const labelEl = button.querySelector('span') || button;
    if (!button.dataset.originalLabel) {
      button.dataset.originalLabel = labelEl.textContent || '';
    }
    labelEl.textContent = '복사됨';
    button.dataset.copied = 'true';
    announce('클립보드에 복사되었습니다.');
    window.clearTimeout(Number(button.dataset.copyTimer || 0));
    const timer = window.setTimeout(() => {
      labelEl.textContent = button.dataset.originalLabel || '복사';
      delete button.dataset.copied;
    }, 1800);
    button.dataset.copyTimer = String(timer);
  }
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest('[data-copy-text], [data-copy-target]') : null;
  if (!target) return;
  if (target.dataset.copyText) {
    copyText(target.dataset.copyText, target);
    return;
  }
  if (target.dataset.copyTarget) {
    const source = document.getElementById(target.dataset.copyTarget);
    if (source && source.textContent) {
      copyText(source.textContent.trim(), target);
    }
  }
});

// Mobile nav drawer
const navToggle = document.getElementById('nav-toggle');
const primaryNav = document.getElementById('primary-nav');
if (navToggle && primaryNav) {
  const setNavOpen = (open) => {
    navToggle.setAttribute('aria-expanded', String(open));
    primaryNav.dataset.open = String(open);
  };

  navToggle.addEventListener('click', () => {
    const open = navToggle.getAttribute('aria-expanded') === 'true';
    setNavOpen(!open);
  });

  primaryNav.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) {
      setNavOpen(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
      setNavOpen(false);
      navToggle.focus();
    }
  });
}

// Accessible tablists (account workflows + install methods)
document.querySelectorAll('[data-tabs]').forEach((root) => {
  const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls') || ''));

  const activate = (index, moveFocus = false) => {
    tabs.forEach((tab, idx) => {
      const selected = idx === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (panels[idx]) {
        panels[idx].hidden = !selected;
      }
    });
    if (moveFocus && tabs[index]) {
      tabs[index].focus({ preventScroll: true });
    }
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(index, false));
    tab.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        activate((index + 1) % tabs.length, true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        activate((index - 1 + tabs.length) % tabs.length, true);
      } else if (event.key === 'Home') {
        event.preventDefault();
        activate(0, true);
      } else if (event.key === 'End') {
        event.preventDefault();
        activate(tabs.length - 1, true);
      }
    });
  });
});

// Catalog search, filters, pagination, and detail dialog
const searchInput = document.getElementById('service-search');
const resetBtn = document.getElementById('reset-filters');
const emptyResetBtn = document.getElementById('empty-reset-btn');
const reqButtons = Array.from(document.querySelectorAll('[data-req]'));
const catButtons = Array.from(document.querySelectorAll('[data-category]'));
const listEl = document.getElementById('catalog-list');
const statusEl = document.getElementById('catalog-status');
const emptyEl = document.getElementById('catalog-empty');
const paginationEl = document.getElementById('catalog-pagination');
const paginationInfo = document.getElementById('pagination-info');
const prevBtn = document.getElementById('prev-page');
const nextBtn = document.getElementById('next-page');
const togglePageSizeBtn = document.getElementById('toggle-page-size');

const dialog = document.getElementById('service-dialog');
const dialogTitle = document.getElementById('dialog-title');
const dialogMeta = document.getElementById('dialog-meta');
const dialogDesc = document.getElementById('dialog-desc');
const dialogPrompt = document.getElementById('dialog-prompt');
const dialogCli = document.getElementById('dialog-cli');
const dialogClose = document.getElementById('dialog-close');
const dialogCopyPrompt = document.getElementById('dialog-copy-prompt');
const dialogCopyCli = document.getElementById('dialog-copy-cli');

let activeService = null;
let lastTrigger = null;

function formatReqLabel(code) {
  if (code === '키') return 'API 키';
  if (code === 'macOS') return 'Mac';
  return code;
}

function openServiceDialog(slug, trigger) {
  const svc = allServices.find((item) => item.slug === slug);
  if (!svc || !dialog) return;
  activeService = svc;
  lastTrigger = trigger || null;

  dialogTitle.textContent = svc.title;
  dialogDesc.textContent = svc.description;
  dialogPrompt.textContent = svc.examplePrompt ? `“${svc.examplePrompt}”` : '원하는 조건을 한국어로 말해 보세요.';
  dialogCli.textContent = svc.cliCommand;

  dialogMeta.innerHTML = '';
  const catTag = document.createElement('span');
  catTag.className = 'meta-tag';
  catTag.textContent = svc.category;
  dialogMeta.appendChild(catTag);

  const slugTag = document.createElement('span');
  slugTag.className = 'meta-tag agate';
  slugTag.textContent = svc.slug;
  dialogMeta.appendChild(slugTag);

  if (svc.requirements.length === 0) {
    const readyTag = document.createElement('span');
    readyTag.className = 'meta-tag';
    readyTag.textContent = '바로 사용';
    dialogMeta.appendChild(readyTag);
  } else {
    svc.requirements.forEach((req) => {
      const reqTag = document.createElement('span');
      reqTag.className = 'meta-tag meta-tag--req';
      reqTag.textContent = formatReqLabel(req);
      dialogMeta.appendChild(reqTag);
    });
  }

  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeServiceDialog() {
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
  if (lastTrigger && typeof lastTrigger.focus === 'function') {
    lastTrigger.focus();
  }
}

if (dialogClose) {
  dialogClose.addEventListener('click', closeServiceDialog);
}

if (dialog) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      closeServiceDialog();
    }
  });
  dialog.addEventListener('cancel', () => {
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      requestAnimationFrame(() => lastTrigger.focus());
    }
  });
}

if (dialogCopyPrompt) {
  dialogCopyPrompt.addEventListener('click', () => {
    if (activeService && activeService.examplePrompt) {
      copyText(activeService.examplePrompt, dialogCopyPrompt);
    }
  });
}

if (dialogCopyCli) {
  dialogCopyCli.addEventListener('click', () => {
    if (activeService) {
      copyText(activeService.cliCommand, dialogCopyCli);
    }
  });
}

function getFilteredServices() {
  const tokens = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return allServices.filter((svc) => {
    if (state.category !== 'all' && svc.category !== state.category) {
      return false;
    }
    if (state.req === 'ready' && svc.requirements.length > 0) {
      return false;
    }
    if (state.req !== 'all' && state.req !== 'ready' && !svc.requirements.includes(state.req)) {
      return false;
    }
    if (tokens.length > 0) {
      const haystack = `${svc.title} ${svc.slug} ${svc.category} ${svc.description} ${svc.examplePrompt}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    }
    return true;
  });
}

function createServiceRow(svc) {
  const li = document.createElement('li');
  li.className = 'service-row';

  const head = document.createElement('div');
  head.className = 'service-row__head';

  const title = document.createElement('h3');
  title.className = 'service-row__title';
  title.textContent = svc.title;
  head.appendChild(title);

  const tags = document.createElement('div');
  tags.className = 'service-row__tags';

  const catTag = document.createElement('span');
  catTag.className = 'meta-tag';
  catTag.textContent = svc.category;
  tags.appendChild(catTag);

  if (svc.requirements.length === 0) {
    const readyTag = document.createElement('span');
    readyTag.className = 'meta-tag';
    readyTag.textContent = '바로 사용';
    tags.appendChild(readyTag);
  } else {
    svc.requirements.forEach((req) => {
      const reqTag = document.createElement('span');
      reqTag.className = 'meta-tag meta-tag--req';
      reqTag.textContent = formatReqLabel(req);
      tags.appendChild(reqTag);
    });
  }
  head.appendChild(tags);

  const body = document.createElement('div');
  body.className = 'service-row__body';

  const desc = document.createElement('p');
  desc.className = 'service-row__desc';
  desc.textContent = svc.description;
  body.appendChild(desc);

  if (svc.examplePrompt) {
    const prompt = document.createElement('p');
    prompt.className = 'service-row__prompt';
    prompt.textContent = `“${svc.examplePrompt}”`;
    body.appendChild(prompt);
  }

  const actions = document.createElement('div');
  actions.className = 'service-row__actions';

  if (svc.examplePrompt) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn--quiet';
    copyBtn.dataset.copyText = svc.examplePrompt;
    copyBtn.textContent = '말 걸기 복사';
    actions.appendChild(copyBtn);
  }

  const detailBtn = document.createElement('button');
  detailBtn.type = 'button';
  detailBtn.className = 'btn btn--quiet';
  detailBtn.dataset.openService = svc.slug;
  detailBtn.textContent = '명령 보기';
  actions.appendChild(detailBtn);

  li.append(head, body, actions);
  return li;
}

function syncUrl() {
  try {
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;
    const url = new URL(window.location.href);
    if (state.query.trim()) url.searchParams.set('q', state.query.trim());
    else url.searchParams.delete('q');

    if (state.category !== 'all') url.searchParams.set('cat', state.category);
    else url.searchParams.delete('cat');

    if (state.req !== 'all') url.searchParams.set('req', state.req);
    else url.searchParams.delete('req');

    window.history.replaceState({}, '', url);
  } catch {
    // Ignore history updates in restricted contexts
  }
}

function renderCatalog() {
  if (!listEl || !statusEl || !emptyEl || !paginationEl) return;

  const filtered = getFilteredServices();
  const total = filtered.length;
  const effectiveSize = state.showAll ? Math.max(total, 1) : state.pageSize;
  const totalPages = Math.max(1, Math.ceil(total / effectiveSize));
  if (state.page > totalPages) state.page = totalPages;

  const startIndex = (state.page - 1) * effectiveSize;
  const slice = filtered.slice(startIndex, startIndex + effectiveSize);

  listEl.innerHTML = '';
  const frag = document.createDocumentFragment();
  slice.forEach((svc) => frag.appendChild(createServiceRow(svc)));
  listEl.appendChild(frag);

  emptyEl.hidden = total > 0;
  paginationEl.hidden = total === 0 || state.showAll || totalPages <= 1;

  if (total === 0) {
    statusEl.textContent = '일치하는 서비스가 없습니다.';
  } else if (state.showAll || total <= effectiveSize) {
    statusEl.textContent = `조건에 맞는 서비스 ${total}개를 모두 표시 중입니다.`;
  } else {
    statusEl.textContent = `조건에 맞는 ${total}개 중 ${startIndex + 1}부터 ${startIndex + slice.length}까지 표시 중입니다.`;
  }

  if (paginationInfo) {
    paginationInfo.textContent = `${state.page} / ${totalPages} 쪽`;
  }
  if (prevBtn) prevBtn.disabled = state.page <= 1;
  if (nextBtn) nextBtn.disabled = state.page >= totalPages;
  if (togglePageSizeBtn) {
    togglePageSizeBtn.textContent = state.showAll ? '8개씩 보기' : '전체 펼치기';
    togglePageSizeBtn.hidden = total <= state.pageSize;
  }

  reqButtons.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.req === state.req));
  });
  catButtons.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.category === state.category));
  });

  syncUrl();
}

if (listEl) {
  listEl.addEventListener('click', (event) => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-open-service]') : null;
    if (!trigger) return;
    openServiceDialog(trigger.dataset.openService, trigger);
  });
}

if (searchInput) {
  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    state.page = 1;
    renderCatalog();
  });
}

reqButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.req = btn.dataset.req || 'all';
    state.page = 1;
    renderCatalog();
  });
});

catButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.category = btn.dataset.category || 'all';
    state.page = 1;
    renderCatalog();
  });
});

function resetFilters() {
  state.query = '';
  state.category = 'all';
  state.req = 'all';
  state.page = 1;
  state.showAll = false;
  if (searchInput) searchInput.value = '';
  renderCatalog();
  if (searchInput) searchInput.focus();
}

if (resetBtn) resetBtn.addEventListener('click', resetFilters);
if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetFilters);

if (prevBtn) {
  prevBtn.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      renderCatalog();
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  });
}

if (nextBtn) {
  nextBtn.addEventListener('click', () => {
    state.page += 1;
    renderCatalog();
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'auto', block: 'start' });
  });
}

if (togglePageSizeBtn) {
  togglePageSizeBtn.addEventListener('click', () => {
    state.showAll = !state.showAll;
    state.page = 1;
    renderCatalog();
  });
}

// Hydrate initial filters from URL parameters if present
try {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('q');
  const cat = params.get('cat');
  const req = params.get('req');
  if (q) {
    state.query = q;
    if (searchInput) searchInput.value = q;
  }
  if (cat && catButtons.some((b) => b.dataset.category === cat)) {
    state.category = cat;
  }
  if (req && reqButtons.some((b) => b.dataset.req === req)) {
    state.req = req;
  }
  if (q || cat || req) {
    renderCatalog();
  }
} catch {
  // Ignore URL query errors
}
