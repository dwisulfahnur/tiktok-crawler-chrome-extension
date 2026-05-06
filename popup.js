'use strict';

const CSV_COLUMNS = [
  'id', 'url', 'timestamp', 'date',
  'author_id', 'author_username', 'author_name',
  'author_avatar', 'author_bio', 'author_verified',
  'author_stats_followers', 'author_stats_following', 'author_stats_hearts', 'author_stats_videos',
  'caption', 'tags', 'tagged_users',
  'video', 'image', 'video_width', 'video_height', 'type',
  'comments_count', 'likes_count', 'views_count', 'shares_count', 'saves_count', 'repost_count',
  'engage_score', 'location', 'is_geo', 'is_ad',
  'music_title', 'music_author', 'duration_sec', 'hashtag',
];

let port = null;
let allPosts = [];
let activeHashtag = '';

// ── Port connection (keeps service worker alive while popup is open) ──────────

function connectPort() {
  port = chrome.runtime.connect({ name: 'popup' });
  port.onMessage.addListener(msg => {
    if (msg.type === 'CRAWL_PROGRESS') loadPosts();
  });
  port.onDisconnect.addListener(() => {
    port = null;
    setTimeout(connectPort, 1000);
  });
}

// ── Storage ───────────────────────────────────────────────────────────────────

function loadPosts() {
  chrome.storage.local.get('crawledPosts', result => {
    allPosts = result.crawledPosts || [];
    render();
  });
}

function getFilteredPosts() {
  const from = document.getElementById('dateFrom').value;
  const to = document.getElementById('dateTo').value;
  if (!from && !to) return allPosts;
  return allPosts.filter(p => {
    if (!p.date) return true;
    const d = p.date.slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
}

// ── Render ────────────────────────────────────────────────────────────────────

function render() {
  const posts = getFilteredPosts();
  document.getElementById('postCount').textContent = posts.length;
  document.getElementById('exportBtn').disabled = posts.length === 0;
  const scrolling = document.getElementById('scrollToggle').checked;
  if (!scrolling) {
    setStatus(posts.length === 0 ? 'No posts collected yet' : `${posts.length} post${posts.length !== 1 ? 's' : ''} collected`);
  }
  renderList(posts);
}

function renderList(posts) {
  const list = document.getElementById('postList');
  list.innerHTML = '';
  const recent = posts.slice(-15).reverse();
  recent.forEach(post => {
    const card = document.createElement('div');
    card.className = 'post-card';

    let thumb;
    if (post.image) {
      thumb = document.createElement('img');
      thumb.className = 'post-thumb';
      thumb.src = post.image;
      thumb.alt = '';
      thumb.addEventListener('error', () => {
        const fallback = document.createElement('div');
        fallback.className = 'no-image';
        thumb.replaceWith(fallback);
      });
    } else {
      thumb = document.createElement('div');
      thumb.className = 'no-image';
    }

    const info = document.createElement('div');
    info.className = 'post-info';

    const author = document.createElement('div');
    author.className = 'post-author';
    author.textContent = '@' + (post.author_username || 'unknown');

    const stats = document.createElement('div');
    stats.className = 'post-stats';
    stats.innerHTML =
      `<span>♥ ${fmtNum(post.likes_count)}</span>` +
      `<span class="post-date">${post.date ? post.date.slice(0, 10) : ''}</span>`;

    info.appendChild(author);
    info.appendChild(stats);
    card.appendChild(thumb);
    card.appendChild(info);
    list.appendChild(card);
  });
}

// ── CSV export ────────────────────────────────────────────────────────────────

function csvEsc(val) {
  if (val == null) return '';
  const s = String(val);
  if (/[,"\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function exportCSV() {
  const posts = getFilteredPosts();
  if (!posts.length) return;

  const from = document.getElementById('dateFrom').value;
  const to = document.getElementById('dateTo').value;
  const tag = activeHashtag.replace(/^#/, '') || 'tiktok';
  const range = from || to ? `${from || ''}_${to || ''}` : 'all';
  const filename = `tiktok_${tag}_${range}.csv`;

  const lines = [
    CSV_COLUMNS.join(','),
    ...posts.map(p => CSV_COLUMNS.map(c => csvEsc(p[c])).join(',')),
  ];
  const bom = '﻿';
  const csv = bom + lines.join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  chrome.downloads.download({ url, filename }, () => URL.revokeObjectURL(url));
}

// ── Auto-scroll ───────────────────────────────────────────────────────────────

async function getActiveTab() {
  return new Promise(resolve =>
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => resolve(tabs[0] || null))
  );
}

function setStatus(text) {
  document.getElementById('statusText').textContent = text;
}

async function applyScrollState() {
  const checkbox = document.getElementById('scrollToggle');
  const delay = parseInt(document.getElementById('speedSelect').value, 10);
  const tab = await getActiveTab();

  if (!tab || !tab.url || !tab.url.includes('tiktok.com')) {
    checkbox.checked = false;
    setStatus('Open a TikTok search page first');
    return;
  }

  const type = checkbox.checked ? 'START_AUTOSCROLL' : 'STOP_AUTOSCROLL';
  chrome.tabs.sendMessage(tab.id, { type, delay }, () => {
    if (chrome.runtime.lastError) {
      checkbox.checked = false;
      setStatus('Reload the TikTok tab first, then try again');
      return;
    }
    setStatus(type === 'START_AUTOSCROLL' ? 'Scrolling...' : 'Scroll stopped');
  });
}

async function syncScrollState() {
  const tab = await getActiveTab();
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: 'GET_STATE' }, response => {
    if (chrome.runtime.lastError) return;
    if (response && response.scrolling) {
      document.getElementById('scrollToggle').checked = true;
      setStatus('Scrolling...');
    }
  });
}

// ── Hashtag from active tab URL ───────────────────────────────────────────────

async function initHashtag() {
  const tab = await getActiveTab();
  if (!tab || !tab.url) return;
  try {
    const u = new URL(tab.url);
    const tagMatch = u.pathname.match(/\/tag\/([^/?#]+)/);
    if (tagMatch) {
      activeHashtag = '#' + decodeURIComponent(tagMatch[1]);
    } else {
      const q = u.searchParams.get('q');
      if (q) activeHashtag = '#' + decodeURIComponent(q).replace(/^#/, '');
    }
  } catch (_) {}
  const label = document.getElementById('hashtagLabel');
  if (activeHashtag) label.textContent = activeHashtag;
}

// ── Utils ─────────────────────────────────────────────────────────────────────

function fmtNum(n) {
  if (n == null) return '0';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

// ── Init ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  connectPort();
  loadPosts();
  initHashtag();
  syncScrollState();

  document.getElementById('scrollToggle').addEventListener('change', applyScrollState);

  document.getElementById('speedSelect').addEventListener('change', () => {
    if (document.getElementById('scrollToggle').checked) applyScrollState();
  });

  document.getElementById('dateFrom').addEventListener('change', render);
  document.getElementById('dateTo').addEventListener('change', render);
  document.getElementById('exportBtn').addEventListener('click', exportCSV);

  document.getElementById('clearBtn').addEventListener('click', () => {
    if (!confirm('Delete all collected posts?')) return;
    chrome.storage.local.remove('crawledPosts', () => {
      allPosts = [];
      render();
    });
  });
});
