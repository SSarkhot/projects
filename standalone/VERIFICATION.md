# Standalone verification

Tested with Node.js 24.22.1, Vite 8.4.2 and headless Microsoft Edge. A clean `npm ci` completed with zero vulnerabilities reported by npm. The production build and all six browser tests passed at `/` and `/neon-arc-preview/`.

The four-project Selected Work update passed seven browser tests using the `/projects/` production base. Every project screenshot loaded locally; the carousel link followed the selected project and opened its supplied website in a separate tab. The project filter and previously shared exhibit URL were also verified.

| Check | Result |
| --- | --- |
| Persistent player before and after the exhibition UI | Same audio element and source over 24 route transitions plus back and forward. Playback continued with volume and mute preserved. No navigation-triggered pause, load, or source change. |
| Direct hash URLs and playback recovery | Direct radio and ad routes, refresh, simulated media failure, and explicit stop passed. |
| Responsive controls | 390 px touch menu, swipe and keyboard carousel, cartridge controls, and no horizontal overflow in the tested mobile and tablet views. |
| Motion and rendering | Heatwave and HoloMosaic initialized in software WebGL2 with one visible scene at a time. Reduced-motion and unavailable-WebGL checks passed. |
| Demos | Countdown expiration and target persistence, ad rotation controls, schedule eligibility, click counting, and all six desktop ad dimensions passed. |
| Accessibility and packaging | Automated axe checks on mobile Home and Advertising passed. Production output contains client assets and licenses. The ad page made no off-origin asset requests. |

This verification uses an original local audio signal. Testing on a physical phone, device-specific media playback, an approved live stream, and manual screen-reader checks remain open. Vite emits a React Router module directive warning during bundling. The tested client routes build and run correctly.
