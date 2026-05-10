# Math Grades

A small installable grade tracker for math quizzes and tests. Grades are stored locally in the browser with `localStorage`, so updates stay on the device.

The tracker can also save a first-semester end date. Once that date is set, it shows Semester 1 average, Semester 2 average, and a course average calculated from the semester percentages.

## Use It

Open `index.html` for a quick desktop preview.

For iPhone home-screen use, publish this folder to a static host such as GitHub Pages, Netlify, or Vercel, then open the hosted URL in Safari and choose Share -> Add to Home Screen.

## Google Classroom Sync

The app uses Google OAuth with this public client ID:

```text
15764967042-570ha4q4r1u1pp9f0d52239aspf0erqd.apps.googleusercontent.com
```

Your Google Cloud OAuth client must allow the hosted site under Authorized JavaScript origins, for example:

```text
https://jbreslok.github.io
```

The OAuth consent screen needs these scopes:

```text
https://www.googleapis.com/auth/classroom.courses.readonly
https://www.googleapis.com/auth/classroom.coursework.me.readonly
```

Classroom imports only returned graded items that look like math quizzes, tests, exams, or assessments. Manual grades still work, and imported Classroom grades are updated instead of duplicated on future syncs.

## Files

- `index.html` - app markup and PWA metadata
- `styles.css` - responsive iPhone-first UI
- `app.js` - grade storage, averaging, add/edit/delete behavior
- `manifest.webmanifest` - installable app manifest
- `service-worker.js` - offline app shell cache
- `icon.svg` - home-screen icon
