# Poem to Book

A private workspace for turning poems into a finished poetry collection, themed as an engraved medieval codex.
Sign-in is locked to one owner account by the Supabase database itself, so hosting the site publicly doesn't open it to anyone else.

The visual style guide is in **[STYLE.md](STYLE.md)**.

## Publish on GitHub Pages

1. Push this folder to a GitHub repository, for example `poem-to-book`.
2. On GitHub, open the repo's **Settings → Pages**.
3. Under **Build and deployment**, choose **Source: Deploy from a branch**, set **Branch: `main`** and **folder: `/ (root)`**, then click **Save**.
4. After about a minute the site is live at `https://<your-username>.github.io/poem-to-book/`.

There's no build step. The site is already compiled, and all paths are relative, so it works from the `/poem-to-book/` sub-path or from a custom domain.

### One Supabase setting

**First Time Setup** sends a confirmation email, and the link in that email has to point back to your new address:

Supabase dashboard → **Authentication → URL Configuration**
- **Site URL**: `https://<your-username>.github.io/poem-to-book/`
- **Redirect URLs**: add the same address

Signing in with a password works without this. Only the confirmation email link needs it.

## Artwork

Every icon, ornament and creature comes from a single engraved art sheet, `art/grid.webp`: a 5 × 5 grid of black-ink drawings with a transparent background. The prompt used to generate it is in [`art/asset-prompt.json`](art/asset-prompt.json), and [STYLE.md](STYLE.md) lists what each cell is used for. The favicon and app icons are made from the emblem in cell 1.

**After editing `theme.css`, `theme.js`, `index.html` or the art**, update the file hashes in `sw.js`. Otherwise people who installed the app keep the cached old version.

## Run locally

Any static file server works, for example:

```
npx serve .
```

Then open the address it prints.

## Files

| Path | Purpose |
|---|---|
| `index.html` | Page shell |
| `theme.css`, `theme.js` | The Engraved Codex theme: visuals, animations, parallax |
| `assets/` | Compiled app (Supabase sync and auth) |
| `manuscript-export.js`, `vendor/` | In-browser DOCX and PDF manuscript export |
| `sw.js`, `workbox-*.js`, `registerSW.js`, `manifest.webmanifest` | Installable app and offline support |
| `art/` | Art sheet and its prompt |
| `.nojekyll` | Tells GitHub Pages to serve files as-is |
