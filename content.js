'use strict';

function currentHashtag() {
  const tagMatch = location.pathname.match(/\/tag\/([^/?#]+)/);
  if (tagMatch) return '#' + decodeURIComponent(tagMatch[1]);
  try {
    const q = new URLSearchParams(location.search).get('q');
    if (q) return '#' + decodeURIComponent(q).replace(/^#/, '');
  } catch (_) {}
  return '';
}

function formatDate(unixSeconds) {
  const d = new Date(unixSeconds * 1000);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// normalizeItem maps a single item from /api/search/general/full/ to a flat record.
// All field names in the web API are camelCase; video durations are in seconds.
function normalizeItem(item) {
  if (!item || !item.id) return null;

  const author      = item.author      || {};
  const video       = item.video       || {};
  const stats       = item.stats       || {};
  const statsV2     = item.statsV2     || {};
  const authorStats = item.authorStats || {};
  const music       = item.music       || {};

  const authorId       = author.id        || null;
  const authorUsername = author.uniqueId  || null;
  const authorName     = author.nickname  || null;
  const authorAvatar   = author.avatarThumb || author.avatarMedium || null;
  const authorBio      = author.signature || null;
  const authorVerified = author.verified  ?? null;

  const authorFollowers = authorStats.followerCount  ?? author.followerCount  ?? null;
  const authorFollowing = authorStats.followingCount ?? null;
  const authorHearts    = authorStats.heartCount     ?? null;
  const authorVideos    = authorStats.videoCount     ?? null;

  const desc = item.desc || '';

  // Prefer challenges[] (API-provided hashtag list) over regex on desc
  let tags = '';
  if (Array.isArray(item.challenges) && item.challenges.length) {
    tags = item.challenges.map(c => '#' + c.title).join(' ');
  } else {
    const m = desc.match(/#[\w\u0080-\uFFFF]+/g);
    tags = m ? m.join(' ') : '';
  }

  let taggedUsers = null;
  if (Array.isArray(item.textExtra)) {
    const users = item.textExtra.filter(t => t.userUniqueId).map(t => t.userUniqueId);
    if (users.length) taggedUsers = users.join(' ');
  }

  const videoUrl    = video.playAddr   || video.downloadAddr || null;
  const imageUrl    = video.cover      || video.originCover  || null;
  const videoWidth  = video.width      ?? null;
  const videoHeight = video.height     ?? null;
  const durationSec = video.duration   != null ? Math.round(video.duration) : null;
  const type        = item.imagePost   ? 'image' : 'video';

  const commentsCount = stats.commentCount ?? null;
  const likesCount    = stats.diggCount    ?? null;
  const viewsCount    = stats.playCount    ?? null;
  const sharesCount   = stats.shareCount   ?? null;
  const savesCount    = stats.collectCount ?? null;
  const repostCount   = statsV2.repostCount != null ? Number(statsV2.repostCount) : null;
  const engageScore   = (likesCount || 0) + (commentsCount || 0);

  const location_ = (item.poi && item.poi.name) || null;
  const isGeo     = !!item.poi;
  const isAd      = item.isAd ?? null;

  const musicTitle  = music.title      || null;
  const musicAuthor = music.authorName || null;

  const createTime = item.createTime || null;

  return {
    id:                     item.id,
    url:                    authorUsername
                              ? `https://www.tiktok.com/@${authorUsername}/video/${item.id}`
                              : null,
    timestamp:              createTime,
    date:                   createTime ? formatDate(createTime) : null,
    author_id:              authorId,
    author_username:        authorUsername,
    author_name:            authorName,
    author_avatar:          authorAvatar,
    author_bio:             authorBio,
    author_verified:        authorVerified,
    author_stats_followers: authorFollowers,
    author_stats_following: authorFollowing,
    author_stats_hearts:    authorHearts,
    author_stats_videos:    authorVideos,
    caption:                desc || null,
    tags,
    tagged_users:           taggedUsers,
    video:                  videoUrl,
    image:                  imageUrl,
    video_width:            videoWidth,
    video_height:           videoHeight,
    type,
    comments_count:         commentsCount,
    likes_count:            likesCount,
    views_count:            viewsCount,
    shares_count:           sharesCount,
    saves_count:            savesCount,
    repost_count:           repostCount,
    engage_score:           engageScore,
    location:               location_,
    is_geo:                 isGeo,
    is_ad:                  isAd,
    music_title:            musicTitle,
    music_author:           musicAuthor,
    duration_sec:           durationSec,
    hashtag:                currentHashtag(),
  };
}

// extractPosts handles /api/search/general/full/ where data[] is mixed-type:
//   entry.type === 1  -> video post  (entry.item)
//   entry.type === 4  -> user cards  (skip)
function extractPosts(json) {
  const candidates = [];

  if (Array.isArray(json.data)) {
    json.data.forEach(entry => {
      if (entry && entry.type === 1 && entry.item) candidates.push(entry.item);
    });
  }

  // Fallback shapes from other endpoints
  if (Array.isArray(json.aweme_list)) candidates.push(...json.aweme_list);
  if (Array.isArray(json.item_list))  candidates.push(...json.item_list);
  if (Array.isArray(json.items))      candidates.push(...json.items);
  if (json.data && !Array.isArray(json.data) && Array.isArray(json.data.item_list)) {
    candidates.push(...json.data.item_list);
  }

  const seen = new Set();
  return candidates.map(normalizeItem).filter(p => {
    if (!p) return false;
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
}

function savePosts(newPosts) {
  if (!newPosts.length) return;
  chrome.storage.local.get('crawledPosts', result => {
    if (chrome.runtime.lastError) return;
    const existing = result.crawledPosts || [];
    const existingIds = new Set(existing.map(p => p.id));
    const toAdd = newPosts.filter(p => !existingIds.has(p.id));
    if (!toAdd.length) return;
    const updated = [...existing, ...toAdd];
    chrome.storage.local.set({ crawledPosts: updated }, () => {
      if (chrome.runtime.lastError) return;
      try {
        chrome.runtime.sendMessage({ type: 'CRAWL_PROGRESS', count: updated.length });
      } catch (_) {
        stopAutoScroll();
      }
    });
  });
}

let scrollTimer = null;

// TikTok's search page uses an inner scroll container, not window.
// Walk up from the center of the viewport to find the first overflowing element.
function getScrollTarget() {
  if (document.documentElement.scrollHeight > window.innerHeight + 50) {
    return window;
  }
  let el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  while (el && el !== document.documentElement) {
    if (el.scrollHeight > el.clientHeight + 50) {
      const { overflowY } = getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll') return el;
    }
    el = el.parentElement;
  }
  return window;
}

function startAutoScroll(delay) {
  stopAutoScroll();
  scrollTimer = setInterval(() => {
    try {
      const target = getScrollTarget();
      const viewport = target === window ? window.innerHeight : target.clientHeight;
      target.scrollBy({ top: viewport * 0.85, behavior: 'smooth' });
    } catch (_) {
      stopAutoScroll();
    }
  }, delay || 2000);
}

function stopAutoScroll() {
  if (scrollTimer !== null) {
    clearInterval(scrollTimer);
    scrollTimer = null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  try {
    switch (message.type) {
      case 'START_AUTOSCROLL':
        startAutoScroll(message.delay || 2000);
        sendResponse({ ok: true, scrolling: true });
        return false;
      case 'STOP_AUTOSCROLL':
        stopAutoScroll();
        sendResponse({ ok: true, scrolling: false });
        return false;
      case 'GET_STATE':
        sendResponse({ scrolling: scrollTimer !== null });
        return false;
    }
  } catch (_) {
    stopAutoScroll();
  }
  return false;
});

window.addEventListener('message', event => {
  if (event.source !== window) return;
  if (!event.data || !event.data.__ttCrawler) return;
  try {
    const posts = extractPosts(event.data.data);
    savePosts(posts);
  } catch (_) {}
});
