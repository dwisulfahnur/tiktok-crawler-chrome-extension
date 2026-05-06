# TikTok Posts Crawler — Chrome Extension

Manifest V3, plain JS/HTML/CSS, no build step. Chrome 111+ required.

## File Overview

| File | World | Timing | Role |
|---|---|---|---|
| `injected.js` | MAIN | document_start | Wraps `window.fetch` and `XMLHttpRequest`; forwards raw API JSON via `window.postMessage` |
| `content.js` | ISOLATED | document_start | Receives postMessage, normalizes posts, deduplicates, saves to `chrome.storage.local` |
| `background.js` | service worker | — | Relays `CRAWL_PROGRESS` from content script to popup via long-lived port |
| `popup.html/css/js` | — | — | Live count + post preview, date filter, auto-scroll toggle, CSV export |

## Data Flow

```
TikTok page JS
  │  (fetch / XHR to /api/search/, /aweme/v1/, etc.)
  ▼
injected.js (MAIN world)
  │  window.postMessage({ __ttCrawler: true, url, data })
  ▼
content.js (ISOLATED world)
  │  extractPosts(json) → normalizeItem(item)[]
  │  deduplicate by aweme_id
  │  chrome.storage.local.set({ crawledPosts: [...] })
  │  chrome.runtime.sendMessage({ type: "CRAWL_PROGRESS", count })
  ▼
background.js (service worker)
  │  popupPort.postMessage({ type: "CRAWL_PROGRESS", count })
  ▼
popup.js
  │  loadPosts() → render()
```

## Intercepted API Patterns

`injected.js` forwards any URL that contains one of:

- `/api/search/`
- `/api/post/`
- `/api/recommend/`
- `/aweme/v1/`
- `/api/item_list/`
- `/api/tag/`

## Response Shapes → Post Extraction (`content.js`)

| Shape | Path in JSON |
|---|---|
| Search results (array) | `data[].item` |
| Search results (object) | `data.item_list[]` |
| Tag / hashtag feed | `aweme_list[]` |
| Recommend feed | `aweme_list[]` |
| Generic item list | `item_list[]` or `items[]` |

All shapes pass through `normalizeItem(item)` and deduplicate on `item.aweme_id`.

## Normalized Field Mappings

| Output field | Source path |
|---|---|
| `id` / `shortcode` | `item.aweme_id` |
| `url` | `https://www.tiktok.com/@{author.unique_id}/video/{aweme_id}` |
| `timestamp` | `item.create_time` (Unix seconds) |
| `date` | `create_time` → `"YYYY-MM-DD HH:MM"` (local timezone) |
| `author_id` | `item.author.uid` or `item.author_user_id` |
| `author_username` | `item.author.unique_id` |
| `author_name` | `item.author.nickname` |
| `author_avatar` | `author.avatar_thumb.url_list[0]` or `avatar_medium.url_list[0]` |
| `author_bio` | `item.author.signature` |
| `author_stats_followers` | `item.author_stats.follower_count` or `item.author.follower_count` |
| `caption` | `item.desc` |
| `tags` | hashtags extracted from `item.desc` (e.g. `#nature #travel`) |
| `tagged_users` | `item.text_extra[type===1].user_unique_id` joined by space |
| `video` | `item.video.play_addr.url_list[0]` or `download_addr.url_list[0]` |
| `image` | `item.video.cover.url_list[0]` or `origin_cover.url_list[0]` |
| `type` | `"image"` if `item.image_post_info` exists, else `"video"` |
| `comments_count` | `item.statistics.comment_count` |
| `likes_count` | `item.statistics.digg_count` |
| `views_count` | `item.statistics.play_count` |
| `shares_count` | `item.statistics.share_count` |
| `engage_score` | `likes_count + comments_count` |
| `location` | `item.poi_info.poi_name` or `null` |
| `is_geo` | `!!item.poi_info` |
| `music_title` | `item.music.title` |
| `music_author` | `item.music.author` |
| `duration_sec` | `item.video.duration / 1000` (ms → s, rounded) |
| `hashtag` | extracted from current page URL (see below) |

## `currentHashtag()` Logic

- `/tag/{name}` → `"#" + name`
- `/search?q=%23{name}` → decode `q`, strip leading `#`, prepend `"#"`

## Auto-Scroll

Controlled via `chrome.runtime.onMessage` in `content.js`:

| Message type | Effect |
|---|---|
| `START_AUTOSCROLL` | `setInterval` calling `window.scrollBy({ top: innerHeight * 0.85, behavior: 'smooth' })` |
| `STOP_AUTOSCROLL` | `clearInterval` |
| `GET_STATE` | Returns `{ scrolling: boolean }` |

Speed choices: Slow 3 s / Normal 2 s / Fast 1 s.

## Storage

Key: `"crawledPosts"` in `chrome.storage.local` — flat array of normalized post objects.  
Write strategy: read → filter new by `id` → append → write back. No raw API blobs stored.

## CSV Export

- BOM-prefixed UTF-8 for Excel compatibility
- Filename: `tiktok_{hashtag}_{from}_{to}.csv` (or `_all` if no date filter)
- 28 columns: `id, url, shortcode, timestamp, date, author_id, author_username, author_name, author_avatar, author_bio, author_stats_followers, caption, tagged_users, tags, video, image, type, comments_count, likes_count, views_count, shares_count, engage_score, location, is_geo, music_title, music_author, duration_sec, hashtag`

## Loading the Extension in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (toggle, top-right)
3. Click **Load unpacked** → select this directory
4. Navigate to `https://www.tiktok.com/tag/{hashtag}`
5. Scroll the page (or use Auto Scroll in the popup)
6. Click the extension icon to see collected posts and export CSV

## Reloading After Code Changes

On `chrome://extensions`, click the **↺ reload** button on the extension card, then hard-refresh the TikTok tab (`Cmd+Shift+R` / `Ctrl+Shift+R`).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| 0 posts after scrolling | API URL didn't match filter patterns — check DevTools Network tab for actual endpoint paths |
| Popup shows stale count | Service worker was terminated; re-open popup to reconnect port |
| CSV download doesn't start | `downloads` permission missing or revoked |
| `chrome.runtime.lastError` in console | Extension was reloaded without refreshing the tab — reload the tab |
