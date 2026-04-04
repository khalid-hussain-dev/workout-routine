# Workout Routine Docs

This workspace has been restructured so the routine can be maintained from one source of truth and regenerated whenever needed.

## Structure

- `source/raw/`
  Original source files moved here for safekeeping.
- `data/workout_data.py`
  Structured workout content, day plans, descriptions, form cues, and metadata.
- `assets/images/exercises/`
  Generated exercise visuals used by both the HTML page and PDFs.
- `assets/branding/`
  Brand assets such as the KH logo.
- `assets/styles/workout.css`
  Shared styling for the HTML output.
- `assets/scripts/auth.js`
  Front-end login/session handling for protected HTML pages.
- `assets/scripts/login.js`
  Login page behavior.
- `assets/scripts/workout.js`
  HTML lightbox / media viewer behavior.
- `assets/scripts/tracker.js`
  Tracker form, submission history, and PDF export behavior.
- `scripts/build_docs.py`
  Generator script for visuals, HTML, PDFs, and a GitHub Pages-ready `docs/` bundle.
- `data/external_media.json`
  Cached web-sourced exercise media lookups for the HTML viewer.
- `output/html/index.html`
  Combined HTML page with generalized and day-by-day sections.
- `output/html/tracker.html`
  Interactive workout logger with comparison labels and visualizations.
- `output/html/login.html`
  Login page for protected local HTML access.
- `docs/`
  GitHub Pages-ready site bundle.
- `output/pdf/generalized-workout-routine.pdf`
  Generalized workout guide.
- `output/pdf/day-by-day/`
  Seven day-specific PDFs.

## Rebuild

Run:

```powershell
python .\scripts\build_docs.py
```

## GitHub Pages

- The generator now creates a publish-ready `docs/` folder.
- In GitHub Pages settings, use the `main` branch and `/docs` as the source.
- After each rebuild, commit and push the updated `docs/` folder so the hosted site refreshes.

## Tracker Notes

- Use `output/html/tracker.html` to log what you actually did for a selected day.
- The tracker compares your logged workout against the planned routine and marks exercises as underdone, matched, or overdone.
- Recovery-day items use completion/minutes instead of sets/reps because the source routine does not define set-based targets for Sunday.
