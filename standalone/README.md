# Neon Arc · Interactive Exhibition

Standalone React and Vite portfolio for Shane Sarkhot. It runs from static files and uses hash URLs such as `/#/projects/neon-arc` and `/#/radio`.

## Local preview

Use Node.js 24.22.1 and npm. From this directory:

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

For a phone on the same Wi-Fi, run `npm.cmd run preview -- --host 0.0.0.0` on the PC and open the **Network** address printed by Vite. Windows Firewall must allow the port on the private network. Stop the preview with Ctrl+C.

For a project Pages URL, set `PAGES_BASE` to the repository path before building and previewing. For a user-site URL leave it unset.

```powershell
$env:PAGES_BASE = '/repository-name/'
npm.cmd run build
$env:NEON_PREVIEW = '1'
npm.cmd test
npm.cmd run preview
```

The playwright tests use local Microsoft Edge by default. Set `NEON_CHROMIUM` to `chrome` to use installed Chrome. Set `NEON_PREVIEW=1` before the test to exercise the production build. `dist/` is the deploy artifact.

## Content and playback

- Edit `apps/static/src/content.json` for the portfolio’s public copy and configuration. The four Selected Work projects use the supplied site screenshots in `apps/static/src/work/` and link to their public sites. The exhibit detail URLs remain available.
- Radio uses one persistent audio element above the hash routes. Playback starts on a click or tap, and volume/mute are local preferences. The included original 24-second test signal loops and is labelled as a demo. Set `radio.streamUrl` to an approved HTTPS stream to use native browser playback. HLS availability depends on browser support. Stream formats and CORS need testing with the approved stream. A full refresh or leaving the site can interrupt playback.
- The countdown uses an illustrative fixed target in SAST, editable in the local browser. The circular demo credits Immedia. The supplied WordPress plugin packages stay private.
- The gallery uses fictional creatives and in-memory counts. Its schedule selector previews campaign eligibility and auto-rotation runs locally. Contact is a placeholder until an approved address is provided. The static edition has no admin, server-form handler, metadata proxy, real ad service, or payment flow.

## Design and distribution

The new moodboard and desktop/mobile mockups guide the composition. `packages/ui/` contains the shared palette, fallback surfaces, exhibition controls, and supplied React Bits components with the prior accessibility and lifecycle fixes. Source notices ship with the artifact. Original references, plugin archives and credentials stay outside the build.

The Pages workflow is manual and requires its approval input. Publish only after the site owner approves and sets the Pages source to GitHub Actions. [GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
