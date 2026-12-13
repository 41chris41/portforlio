# Portfolio — Christian Ågedal

A static English portfolio for GitHub Pages. HTML, CSS and JavaScript are served directly; no application framework, build step, analytics or external font/animation requests are required.

## Pages

- `index.html`: introduction, a local wireframe animation, selected projects and sketchbook preview.
- `cv.html`: employment, education, skills, languages, a downloadable PDF and a print button.
- `certifications.html`: course descriptions, listed video durations, completion dates and certificate links.
- `past-experience.html`: detailed employment, education and practical experience.
- `current-projects.html`: practical builds, Linux server, repairs, writing and a future-projects column for NordPart Webengine and a cyberdeck. Planned work is labelled separately and linked from the homepage.
- `art.html`: all twelve original sketches, with captions and keyboard gallery controls.
- `about.html` and `contact.html`: background and public contact information.
- `main.css` / `scripts.js`: responsive styles and progressive enhancements.
- `hero-animation.js` / `assets/kinetic-form.svg`: lightweight homepage animation and static fallback. Motion pauses offscreen, respects reduced-motion preferences and has a Pause/Play control.

## Local preview

From the project directory:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. Stop the server with Ctrl+C. Opening `index.html` directly also works.

## Editing content

Edit the HTML page directly. Navigation is deliberately present in every page, so it also works without JavaScript. When adding a page, update the navigation in all eight files and `sitemap.xml`.

Employment and education were updated from the supplied CV on 8 December 2026. Earlier business and practical-project descriptions remain from the original site. Keep the public contact email consistent. Exact role end dates and study status should be updated as they change.

The original CV is not stored in this public repository; its address, phone number and private email were not copied. The printable CV uses the portfolio contact address. After editing the public CV or its print styles, run `node tools/check-site.cjs --export-cv` to regenerate `assets/Christian-Agedal-CV.pdf` and review the PDF before publishing.

### Courses and certificates

`assets/certificates/` holds five Udemy PDF certificates, responsive WebP previews, and a public security-training PDF. `certificate-manifest.json` records the certificate details. `assets/course-details.json` records the course-page descriptions, exact listed durations and source URLs, checked on 8 December 2026. These JSON files document the sources; the page itself is static HTML. Update both the HTML and metadata when changing a course.

The rounded hours on the course page describe video content, not total study time. Completion dates come from the supplied certificates. Udemy course completion is listed as such; the networking course does not establish a Cisco CCNA credential and the business overview does not establish an MBA degree.

The security certificate shows 112 hours of theory and 45 hours of practice, and an expiry date of 20 September 2026. It is presented as a historical training record. The public PDF is a flattened copy with the birth date and guard ID permanently removed. The source certificate remains outside the repository. Replace the historical record when a renewed certificate is supplied.

### Images

All original work and art images remain in `assets/images/`. Page thumbnails use WebP variants in `assets/images/optimized/`, with explicit dimensions, responsive `srcset` and lazy loading below the first screen. Opening a gallery image loads its original. Certificate previews open at a larger size; PDF links provide the full document.

To regenerate work/art previews after adding images:

```powershell
python -m pip install Pillow
python tools/optimize-images.py
```

This writes 480px and 960px variants (without upscaling), preserves orientation and embedded colour profiles, and updates `assets/images/image-manifest.json`. Update the relevant HTML paths, dimensions and `srcset` when adding an image. Originals are never overwritten.

## Browser checks

`tools/check-site.cjs` uses Playwright only for development checks. The live website has no package dependencies. With Playwright available to Node:

```powershell
node tools/check-site.cjs
```

If needed, install Playwright locally for testing with `npm install --no-save --package-lock=false playwright`. The check script uses the installed Windows Edge browser, or `BROWSER_PATH` when specified. On other systems, install Playwright Chromium with `npx playwright install chromium`.

The script serves a temporary local preview under `/portforlio/`, checks all pages at 1440px, 390px and 320px, checks local links/images and console errors, exercises keyboard gallery controls/focus restoration, verifies no-JavaScript navigation, and checks CV print behaviour. `SCREENSHOT_DIR` optionally saves screenshots and a print preview outside the site.

## Basic security

Each HTML page has a Content Security Policy allowing local scripts, styles and images, while blocking embedded objects, form submissions and unexpected resource origins. If you intentionally add external fonts, media or services later, update that policy narrowly. GitHub Pages manages HTTPS; the policy is in HTML because this repository does not configure the hosting response headers.

Local environment files and private keys are excluded by `.gitignore`. Keep credentials and private source documents outside the public repository. GitHub secret scanning and push protection are enabled, and `main` is protected against force-pushes and deletion while ordinary publishing remains available.

Gallery previews omit camera metadata. The current original fence photo also has its location metadata removed without changing its pixels. Older Git commits retain the previous original; this update does not rewrite repository history.

## Publishing

The intended URL is https://41chris41.github.io/portforlio/. Relative links and asset paths support the GitHub Pages project prefix. Canonical metadata and the sitemap use that URL; update them if the site moves. Review changes locally, then commit and push through your normal GitHub Pages workflow. No hosting changes are needed.

## Useful next content improvements

1. Add one detailed technical case study with a clear problem, your contribution, tools used, screenshots and a measured result.
2. Add a short engineering project example from CAD or Multisim when it is ready to share.
3. Update each ongoing project when its status changes; record a completion date and outcome rather than a subjective percentage.
4. Add new course certificates and replace the historical security certificate after renewal.
