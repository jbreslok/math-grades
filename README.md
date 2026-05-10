# Math Grades

A small installable grade tracker for math quizzes and tests. Grades are stored locally in the browser with `localStorage`, so updates stay on the device.

## Use It

Open `index.html` for a quick desktop preview.

For iPhone home-screen use, publish this folder to a static host such as GitHub Pages, Netlify, or Vercel, then open the hosted URL in Safari and choose Share -> Add to Home Screen.

## Files

- `index.html` - app markup and PWA metadata
- `styles.css` - responsive iPhone-first UI
- `app.js` - grade storage, averaging, add/edit/delete behavior
- `manifest.webmanifest` - installable app manifest
- `service-worker.js` - offline app shell cache
- `icon.svg` - home-screen icon
