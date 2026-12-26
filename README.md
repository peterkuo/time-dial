# Time Dial

[Open Time Dial](https://peterkuo.github.io/time-dial/) · [Public App Directory](https://peterkuo.github.io/webApps/)

An interactive **gear-coupled analog clock and 60-base elapsed time bar** designed for elementary school learners (grades 1–6), parents, and teachers. It runs 100% locally in your browser with zero ads, zero tracking of user actions, and full offline support.

> Current release: **v002 · Beta** — core dial mechanics, clean 80/20 default dial with collapsible 60-base elapsed bar, improved 24h Read/Set/Elapsed quizzes, URL hash challenges, 18 languages, and standalone offline HTML.

## Features

- **Real gear-coupled clock hands**: Drag the minute hand with one finger or mouse and watch the hour hand rotate continuously at the exact mechanical ratio (6°/min vs 0.5°/min), wrapping cleanly across 12 o'clock. Keyboard arrow keys and `PageUp`/`PageDown` are also supported.
- **Toggleable learning aids**: Show or hide the **5-minute outer ring** (05–55, 00) and switch between **12h (AM/PM)** and **24h** formats.
- **60-base elapsed time bar**: Set Start and End times (drag handles on the bar or pull straight from the clock) to draw the live **elapsed sector arc** on the clock face and see the hour/minute sum plus step-by-step **60-base bridge decomposition** (overnight spans supported). Includes a smooth **Play arc** animation.
- **Three practice modes**:
  - **Read**: Read the analog clock and enter the hour and minute.
  - **Set**: Drag the hands to match the target time; wrong answers reveal dashed guide hands.
  - **Elapsed**: Calculate how many hours and minutes pass between Start and End before revealing the bridge steps.
- **URL Hash challenge sharing**: Click **Share** on the main screen to copy a link containing the exact mode, difficulty, display settings, and question (`#mode=...&t=...&start=...&end=...`). No data leaves your browser.
- **Crisp mechanical audio**: Subtle WebAudio tick/chime sounds play only while actively moving the hands or checking answers (can be toggled in **?**). Note: phones in silent mode may mute audio.

## Privacy and Page Views

Preferences (language, 5-minute ring, 12/24h format, tick sound, difficulty) are stored locally in `localStorage` only. No accounts, no uploads, and no external CDNs.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/time-dial/` using a fixed title and random cache buster. URL parameters, hash challenges, settings, and user actions are never sent. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and Offline Use

Browser tabs check for a new release when opened or reloaded. Installed home-screen apps keep a separate copy and update only via **? → Check for updates and install**. Both modes remain usable offline after the first online load.

To save a permanent standalone offline copy, press **Ctrl+S** / **⌘S** or use **? → Download offline HTML**. The downloaded `time-dial.html` works directly via `file://` and never auto-updates.

- **iPhone / iPad**: Open in Safari, tap **Share** → **Add to Home Screen** → **Add**.
- **Android**: Open in Chrome, tap **⋮** → **Install** or **Add to Home screen**.

## Languages

Automatic uses the browser's primary language (or English if unsupported). Includes all 18 directory languages, with full localized interface strings and `dir="rtl"` support for Arabic.

## Version History

Open **?** and expand **Version history** while online to inspect archived previous releases (if any). Each archived copy stays fixed and isolates its own settings.

## Development

Requires Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs tools/clock-engine.test.mjs
node tools/preview.mjs
```

After release authorization on a clean `main` branch, publish with `node tools/publish.mjs` (or via `webapp-kit/tools/publish-app.mjs time-dial --publish --queue`).

## Author and License

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
