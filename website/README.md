# Audio Drop Website

Standalone Vite + React landing website for Audio Drop.

## Scripts

From `projectK/website`:

```sh
npm install
npm run dev
npm run build
npm run preview
```

## Implementation Notes

- This website is intentionally isolated from the React Native app in `projectKfrontend`.
- No existing mobile routes/imports are modified.
- Core section anchors:
  - `#how-it-works`
  - `#features`
  - `#safety`
  - `#early-access`
- Early access CTA uses client-side email validation and a `mailto:` fallback by design (no backend API wiring in v1).

## Placeholder Assets

The landing page currently uses polished placeholders for brand and product visuals.
Each placeholder is documented inline in `src/App.jsx` with replacement comments.

Planned final asset mapping is documented in:

- `src/assets/README.md`
