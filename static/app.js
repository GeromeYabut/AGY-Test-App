/* ============================================================
   BigQuery Release Notes — Main JavaScript
   ============================================================ */

let allEntries = [];
let activeFilter = 'all';
let tweetLink = '';

// ── Category colour map ──────────────────────────────────────
const CAT_CLASS = {
  'Feature':        'cat-feature',
  'Announcement':   'cat-announcement',
  'Breaking Change':'cat-breaking',
  'Deprecation':    'cat-deprecation',
  'Issue':          'cat-issue',
  'Fix':            'cat-fix',
};

function getCatClass(cat) {
  for (const [key, cls] of Object.entries(CAT_CLASS)) {
    if (cat.toLowerCase().includes(key.toLowerCase())) return cls;
  }
  return 'cat-default';
}

// ── Fetch feed from Flask API ────────────────────────────────
async function loadFeed() {
  setLoadingState();

  try {
    const res  = await fetch('/api/feed');
    const data = await res.json();

    if (!data.success) throw new Error(data.error || 'Unknown error');

    allEntries = data.entries;

    const upd = document.getElementById('feed-updated');
    if (upd) upd.textContent = data.feed_updated || 'Just now';

    document.getElementById('filter-bar').style.display = '';
    renderEntries(getFilteredEntries());

  } catch (err) {
    showErrorState(err.message);
  } finally {
    stopSpinner();
  }
}

// ── Filtering logic ──────────────────────────────────────────
function getFilteredEntries() {
  const query = (document.getElementById('search-input')?.value || '').toLowerCase().trim();

  return allEntries.filter(entry => {
    const matchesFilter =
      activeFilter === 'all' ||
      entry.categories.some(c => c.toLowerCase().includes(activeFilter.toLowerCase()));

    const searchTarget = (entry.title + ' ' + entry.snippet + ' ' + entry.categories.join(' ')).toLowerCase();
    const matchesSearch = !query || searchTarget.includes(query);

    return matchesFilter && matchesSearch;
  });
}

function filterEntries() {
  const filtered = getFilteredEntries();
  renderEntries(filtered);
}

function setFilter(filter, btn) {
  activeFilter = filter;
  document.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  filterEntries();
}

function clearSearch() {
  const input = document.getElementById('search-input');
  if (input) input.value = '';
  filterEntries();
}

// ── Render entry cards ───────────────────────────────────────
function renderEntries(entries) {
  const container = document.getElementById('entries-container');
  const countEl   = document.getElementById('results-count');

  if (countEl) {
    countEl.textContent = entries.length === 1
      ? '1 result'
      : `${entries.length} results`;
  }

  if (entries.length === 0) {
    container.innerHTML = '';
    showEmptyState();
    return;
  }

  hideStates();
  container.innerHTML = '';

  entries.forEach((entry, idx) => {
    const card = document.createElement('div');
    card.className = 'entry-card';
    card.style.animationDelay = `${idx * 0.04}s`;

    const cats = entry.categories.length
      ? entry.categories.map(c => `<span class="category-pill ${getCatClass(c)}">${escapeHtml(c)}</span>`).join('')
      : '<span class="category-pill cat-default">Update</span>';

    card.innerHTML = `
      <div class="card-header">
        <span class="card-date-badge">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="3"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          ${escapeHtml(entry.formatted_date)}
        </span>
        <div class="card-categories">${cats}</div>
      </div>
      <div class="card-content">${entry.content_html}</div>
      <div class="card-footer">
        <a class="card-link" href="${escapeHtml(entry.link)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
            <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
          </svg>
          View on docs
        </a>
        <button class="tweet-card-btn" onclick="openTweetModal(event, '${escapeAttr(entry.formatted_date)}', '${escapeAttr(entry.snippet)}', '${escapeAttr(entry.link)}')">
          <svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.253 5.623 5.912-5.623Zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
          </svg>
          Share on X
        </button>
      </div>`;

    container.appendChild(card);
  });
}

// ── Tweet modal ──────────────────────────────────────────────
function openTweetModal(event, date, snippet, link) {
  event.stopPropagation();
  tweetLink = link;

  const MAX_TWEET = 280;
  const linkLen   = 24; // t.co link is ~23 chars + 1 space
  const tag       = '#BigQuery #GoogleCloud';
  const tagLen    = tag.length + 1; // +space

  const available = MAX_TWEET - linkLen - tagLen - 2; // 2 = newlines
  const body = snippet.length > available
    ? snippet.slice(0, available - 1) + '…'
    : snippet;

  const tweetText = `📢 BigQuery Update — ${date}\n\n${body}\n\n${tag}`;

  const textarea = document.getElementById('tweet-text');
  textarea.value = tweetText;
  updateCharCount();

  document.getElementById('tweet-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  setTimeout(() => textarea.focus(), 100);
}

function closeTweetModal() {
  document.getElementById('tweet-modal').classList.add('hidden');
  document.body.style.overflow = '';
}

function openTwitter() {
  const text   = document.getElementById('tweet-text').value;
  const params = new URLSearchParams({ text: text + '\n\n' + tweetLink });
  window.open(`https://twitter.com/intent/tweet?${params}`, '_blank', 'noopener,noreferrer,width=600,height=550');
}

function updateCharCount() {
  const textarea  = document.getElementById('tweet-text');
  const countEl   = document.getElementById('char-count');
  const len       = textarea.value.length;
  countEl.textContent = `${len} / 280`;
  countEl.className = 'char-count';
  if (len > 260) countEl.classList.add('danger');
  else if (len > 240) countEl.classList.add('warning');
}

// ── UI state helpers ─────────────────────────────────────────
function setLoadingState() {
  const btn = document.getElementById('refresh-btn');
  btn.disabled = true;
  btn.classList.add('spinning');

  document.getElementById('loading-state').classList.remove('hidden');
  document.getElementById('error-state').classList.add('hidden');
  document.getElementById('empty-state').classList.add('hidden');
  document.getElementById('entries-container').innerHTML = '';
}

function stopSpinner() {
  const btn = document.getElementById('refresh-btn');
  btn.disabled = false;
  btn.classList.remove('spinning');
  document.getElementById('loading-state').classList.add('hidden');
}

function showErrorState(message) {
  document.getElementById('error-message').textContent = message || 'Unable to load release notes.';
  document.getElementById('error-state').classList.remove('hidden');
  document.getElementById('loading-state').classList.add('hidden');
}

function showEmptyState() {
  document.getElementById('empty-state').classList.remove('hidden');
}

function hideStates() {
  document.getElementById('loading-state').classList.add('hidden');
  document.getElementById('error-state').classList.add('hidden');
  document.getElementById('empty-state').classList.add('hidden');
}

// ── Escape helpers ───────────────────────────────────────────
function escapeHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

function escapeAttr(str) {
  // Safe for single-quoted HTML attributes passed via onclick
  return String(str)
    .replace(/\\/g,'\\\\')
    .replace(/'/g,"\\'")
    .replace(/"/g,'\\"')
    .replace(/\n/g,' ')
    .replace(/\r/g,'');
}

// ── Close modal on overlay click ─────────────────────────────
document.getElementById('tweet-modal').addEventListener('click', function(e) {
  if (e.target === this) closeTweetModal();
});

// ── Close modal on Escape key ─────────────────────────────────
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') closeTweetModal();
});

// ── Auto-load on page start ───────────────────────────────────
loadFeed();
