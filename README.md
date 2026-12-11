# 🎤 SingStage — YouTube Karaoke Camera

A 100% free, zero-backend karaoke web app where you paste any **YouTube** or **YouTube Music** link, turn on your **camera**, see **live synced lyrics** pop up over your video, and **record** your performance right in the browser.

## Features
- **YouTube & YouTube Music Player**: Paste any `youtube.com`, `youtu.be`, `music.youtube.com`, or `shorts` link.
- **Auto-Synced Lyrics**: Automatically fetches timestamped `.lrc` lyrics via [LRCLIB](https://lrclib.net/), with manual search, custom `.lrc` paste/upload, and `±0.5s` sync offset controls.
- **Camera Stage & Filters**: Live mirrored webcam preview with Natural, Neon Stage, Warm Sunset, Classic B&W, and Retro VHS filters.
- **Record with Burned-In Lyrics**: Records your camera + live lyrics overlay + microphone into a downloadable `.webm` (or `.mp4`) video. Optional **+ Tab Audio** lets you capture the browser tab's YouTube audio when wearing headphones.
- **Try Demo Mode**: Built-in synth backing track + synced lyrics so you can test everything immediately.

## Deploy Online for Free (No Coding Setup Needed)

### Option 1: Netlify Drop (Fastest — 30 seconds, no Git needed)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop) and sign up for a free account.
2. Drag and drop the `karaoke-cam` folder onto the page.
3. Netlify instantly gives you a public `https://...netlify.app` link anyone can open!

### Option 2: Cloudflare Pages (Free & unlimited bandwidth)
1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Drag and drop the `karaoke-cam` folder and deploy.
3. Share your free `https://...pages.dev` URL!

### Option 3: GitHub Pages
1. Create a public GitHub repository and push this folder (`index.html`, `styles.css`, `app.js`).
2. Go to **Settings** → **Pages** → **Deploy from a branch** (`main` / `/ (root)`).
3. Your site goes live at `https://<your-username>.github.io/<repo-name>/`.

> **Note:** Camera and microphone access in browsers requires `https://` (all three free hosts above give you HTTPS automatically) or `http://localhost` when testing locally.
