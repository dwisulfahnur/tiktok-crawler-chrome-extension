# TikTok Posts Crawler

A Chrome extension that passively collects TikTok search results as you scroll. It intercepts TikTok's own API responses — no scraping, no login required — and stores normalized post data locally for CSV export.

## Features

- Intercepts TikTok's internal search API (`/api/search/general/full/`) in real time
- Collects 36 fields per post: author stats, engagement metrics, video info, music, hashtags, and more
- Auto-scroll with adjustable speed (Slow / Normal / Fast)
- Date range filter before export
- BOM-prefixed UTF-8 CSV (opens correctly in Excel)
- All data stored locally in `chrome.storage.local` — nothing leaves your browser
- Deduplicates posts across scroll sessions

## Requirements

- Google Chrome 111 or later
- No account or API key needed

---

## Installation

This extension is not published on the Chrome Web Store. Load it manually as an unpacked extension.

**Step 1 — Download the files**

Clone or download this repository so all files are in a single folder on your computer.

**Step 2 — Open Chrome Extensions**

In Chrome, navigate to:
```
chrome://extensions
```

**Step 3 — Enable Developer Mode**

Toggle **Developer mode** on (top-right corner of the Extensions page).

**Step 4 — Load the extension**

Click **Load unpacked**, then select the folder containing this project's files (`manifest.json` must be at the root of the selected folder).

The extension icon will appear in your Chrome toolbar. If you don't see it, click the puzzle-piece icon and pin **TikTok Posts Crawler**.

---

## How to Use

### 1. Go to TikTok search

Navigate to a TikTok keyword search in Chrome:

```
https://www.tiktok.com/search?q=your+keyword
```

> The extension only collects posts on `tiktok.com`. It does nothing on other sites.

### 2. Open the popup

Click the **TikTok Posts Crawler** icon in the toolbar. The popup shows the detected hashtag, current post count, and the last 15 collected posts.

### 3. Scroll to collect

Scroll down the search results page manually, or use **Auto Scroll**:

- Check the **Auto Scroll** toggle in the popup
- Select a scroll speed: **Slow (3 s)**, **Normal (2 s)**, or **Fast (1 s)**
- The page will scroll automatically and collect posts as they load
- Uncheck the toggle to stop

> **Tip:** Keep the TikTok tab active while auto-scrolling. If the popup says *"Reload the TikTok tab first"*, do a hard refresh (`Ctrl+R` / `Cmd+R`) on the TikTok tab and try again.

### 4. Filter by date (optional)

Use the **From** and **To** date pickers to narrow the export to a specific date range. The post count badge updates instantly.

### 5. Export to CSV

Click **Export CSV**. The file downloads automatically with the filename:

```
tiktok_{keyword}_{from}_{to}.csv
```

Open it in Excel, Google Sheets, or any CSV tool.

### 6. Clear data

Click **Clear Data** to wipe all stored posts. This is permanent — export first if you need the data.

---

## CSV Columns

| Column | Description |
|---|---|
| `id` | TikTok post ID |
| `url` | Direct link to the post |
| `timestamp` | Unix timestamp (seconds) |
| `date` | Local date/time `YYYY-MM-DD HH:MM` |
| `author_id` | Author's internal user ID |
| `author_username` | `@username` |
| `author_name` | Display name |
| `author_avatar` | Avatar thumbnail URL |
| `author_bio` | Profile bio |
| `author_verified` | `true` / `false` |
| `author_stats_followers` | Follower count |
| `author_stats_following` | Following count |
| `author_stats_hearts` | Total profile likes |
| `author_stats_videos` | Total videos posted |
| `caption` | Full post caption text |
| `tags` | Hashtags from the post |
| `tagged_users` | Mentioned usernames (space-separated) |
| `video` | Playable video URL |
| `image` | Cover image URL |
| `video_width` | Video width in pixels |
| `video_height` | Video height in pixels |
| `type` | `video` or `image` |
| `comments_count` | Number of comments |
| `likes_count` | Number of likes (diggs) |
| `views_count` | Number of plays |
| `shares_count` | Number of shares |
| `saves_count` | Number of saves (collects) |
| `repost_count` | Number of reposts |
| `engage_score` | `likes + comments` |
| `location` | Location tag name (if set) |
| `is_geo` | `true` if post has location |
| `is_ad` | `true` if post is a paid ad |
| `music_title` | Background music title |
| `music_author` | Music author name |
| `duration_sec` | Video duration in seconds |
| `hashtag` | Search keyword used (from URL) |

---

## Troubleshooting

**Auto Scroll toggle reverts / says "Reload the TikTok tab first"**  
The content script wasn't running. Hard-refresh the TikTok tab (`Cmd+R` / `Ctrl+R`) after loading or reloading the extension, then try again.

**Posts count stays at 0 while scrolling**  
TikTok may have changed its API endpoint paths. Open DevTools → Network tab on the TikTok page, filter by `search`, and check the actual request URLs. The extension intercepts URLs containing `/api/search/`.

**CSV doesn't download**  
Make sure Chrome hasn't blocked the `downloads` permission. Check `chrome://extensions` → Details → Permissions for this extension.

**Extension stops collecting after a while**  
Re-open the popup to reconnect the background service worker. The post count will refresh automatically.

**After updating the extension files**  
Go to `chrome://extensions` and click the **↺ reload** button on the extension card, then hard-refresh the TikTok tab.

---

## Privacy

All collected data is stored locally in your browser (`chrome.storage.local`). Nothing is sent to any external server. Clearing the extension data or clicking **Clear Data** removes everything permanently.
