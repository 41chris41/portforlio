/*
 * Optional browser verification. Requires Playwright in the calling environment;
 * the website itself has no npm dependencies.
 *
 * node tools/check-site.cjs
 * Add --export-cv to refresh the public PDF from cv.html.
 * BROWSER_PATH can select a Chromium/Edge binary.
 * SCREENSHOT_DIR optionally saves desktop and mobile page screenshots.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const prefix = '/portforlio/';
const pages = ['index.html', 'cv.html', 'certifications.html', 'past-experience.html',
  'current-projects.html', 'art.html', 'about.html', 'contact.html'];
const viewports = [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
  { width: 320, height: 740 },
];
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
  '.pdf': 'application/pdf', '.xml': 'application/xml; charset=utf-8',
};
const failures = [];
const runtimeErrors = new Set();
const localLinks = new Set();
let checks = 0;
let origin;

function check(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

const server = http.createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end(); return; }
  if (!pathname.startsWith(prefix)) { response.writeHead(404).end(); return; }
  const relative = pathname.slice(prefix.length) || 'index.html';
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
  fs.stat(file, (statError, stats) => {
    if (statError || !stats.isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stats.size,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(response);
  });
});

function observe(page) {
  // Browsers ask for /favicon.ico when displaying a bare image document. That
  // implicit origin-level URL is outside a GitHub Pages project, and is not a
  // resource referenced by our HTML. Keep all page/asset errors visible.
  const standaloneImageFavicon = (url) => url === `${origin}/favicon.ico` &&
    /\.(?:jpe?g|png|webp)$/i.test(new URL(page.url()).pathname);
  page.on('pageerror', (error) => runtimeErrors.add(`JavaScript: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' && !standaloneImageFavicon(message.location().url)) {
      runtimeErrors.add(`Console: ${message.text()} (${message.location().url})`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && !standaloneImageFavicon(response.url())) {
      runtimeErrors.add(`HTTP ${response.status()}: ${response.url()}`);
    }
  });
  page.on('requestfailed', (request) => {
    runtimeErrors.add(`Request failed: ${request.url()} (${request.failure()?.errorText})`);
  });
}

async function loadImages(page, label) {
  // Scrolling each image into view also exercises native lazy loading.
  // The animation's static fallback is intentionally hidden after enhancement.
  const images = page.locator('main img:not([hidden])');
  for (let i = 0; i < await images.count(); i += 1) {
    const image = images.nth(i);
    await image.scrollIntoViewIfNeeded();
    try {
      await image.evaluate((element) => new Promise((resolve, reject) => {
        if (element.complete) {
          element.naturalWidth > 0 ? resolve() : reject(new Error(element.currentSrc));
          return;
        }
        const timeout = setTimeout(() => reject(new Error(element.currentSrc)), 10000);
        element.addEventListener('load', () => { clearTimeout(timeout); resolve(); }, { once: true });
        element.addEventListener('error', () => {
          clearTimeout(timeout);
          reject(new Error(element.currentSrc));
        }, { once: true });
      }));
      check(true, `${label}: image loaded`);
    } catch (error) {
      check(false, `${label}: image failed to load: ${error.message}`);
    }
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

async function inspectPage(page, file, viewport, screenshots) {
  const label = `${file} at ${viewport.width}px`;
  const response = await page.goto(`${origin}${prefix}${file}`, { waitUntil: 'networkidle' });
  check(response.status() === 200, `${label}: page did not return HTTP 200`);
  check(await page.locator('main').count() === 1, `${label}: expected one main landmark`);
  check(await page.locator('h1').count() === 1, `${label}: expected one h1`);
  check(await page.locator('h1').first().isVisible(), `${label}: h1 is not visible`);
  check(await page.locator('meta[name="description"]').count() === 1,
    `${label}: expected one page description`);
  const nav = await page.locator('.top-nav a').evaluateAll((links) => links.map((link) => ({
    href: link.getAttribute('href'), current: link.getAttribute('aria-current'),
  })));
  check(JSON.stringify(nav.map((link) => link.href)) === JSON.stringify(pages),
    `${label}: inconsistent navigation links or ordering`);
  check(nav.filter((link) => link.current === 'page').length === 1 &&
    nav.some((link) => link.href === file && link.current === 'page'),
  `${label}: incorrect current navigation item`);
  await loadImages(page, label);
  const geometry = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    // Report likely culprits if this assertion fails.
    overflowing: [...document.querySelectorAll('body *')].filter((element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && (box.right > window.innerWidth + 1 || box.left < -1) &&
        getComputedStyle(element).position !== 'fixed';
    }).slice(0, 8).map((element) => `${element.tagName.toLowerCase()}.${element.className}`),
  }));
  check(geometry.content <= geometry.viewport + 1,
    `${label}: horizontal overflow (${geometry.content}/${geometry.viewport}); ${geometry.overflowing.join(', ')}`);
  const links = await page.locator('a[href], link[href]').evaluateAll((elements) =>
    elements.map((element) => element.href));
  links.filter((href) => href.startsWith(origin)).forEach((href) => localLinks.add(href.split('#')[0]));
  if (screenshots && viewport.width !== 320) {
    await page.screenshot({ path: path.join(screenshots, `${file.replace('.html', '')}-${viewport.width}.png`), fullPage: true });
  }
  console.log(`Checked ${label}`);
}

async function inspectLightbox(page) {
  await page.goto(`${origin}${prefix}art.html`, { waitUntil: 'networkidle' });
  const links = page.locator('a[data-lightbox]');
  assert.ok(await links.count() > 1, 'Art gallery needs at least two image links');
  const first = links.first();
  const firstSource = await first.getAttribute('href');
  const secondSource = await links.nth(1).getAttribute('href');
  await first.focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('dialog.lightbox');
  await dialog.waitFor({ state: 'visible' });
  check(await dialog.getAttribute('open') !== null, 'Gallery: keyboard activation did not open modal');
  check(await dialog.locator('img').getAttribute('src') === new URL(firstSource, page.url()).href,
    'Gallery: first image is not the original linked image');
  check(await dialog.locator('.lightbox-caption').innerText() !== '', 'Gallery: caption is empty');
  check(await page.evaluate(() => document.body.style.overflow === 'hidden'),
    'Gallery: background scrolling is not locked');
  await page.keyboard.press('ArrowRight');
  check(await dialog.locator('img').getAttribute('src') === new URL(secondSource, page.url()).href,
    'Gallery: right arrow did not show next image');
  await page.keyboard.press('ArrowLeft');
  check(await dialog.locator('img').getAttribute('src') === new URL(firstSource, page.url()).href,
    'Gallery: left arrow did not show previous image');
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    check(await dialog.evaluate((element) => element.contains(document.activeElement)),
      `Gallery: Tab escaped modal on step ${i + 1}`);
  }
  await dialog.locator('.lightbox-close').focus();
  await page.keyboard.press('Shift+Tab');
  check(await dialog.locator('.lightbox-next').evaluate((element) => element === document.activeElement),
    'Gallery: Shift+Tab did not wrap to the last control');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  check(await first.evaluate((element) => element === document.activeElement),
    'Gallery: closing did not restore focus to original link');
  check(await page.evaluate(() => document.body.style.overflow !== 'hidden'),
    'Gallery: closing did not restore background scrolling');
  console.log('Checked keyboard gallery interaction');
}

async function inspectAnimation(page) {
  await page.setViewportSize(viewports[0]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${origin}${prefix}index.html`, { waitUntil: 'networkidle' });
  const canvas = page.locator('#hero-canvas');
  const toggle = page.locator('.motion-toggle');
  const snapshot = () => canvas.evaluate((element) => element.toDataURL());
  check(await canvas.isVisible(), 'Animation: canvas did not replace the fallback');
  const first = await snapshot();
  await page.waitForTimeout(180);
  check(await snapshot() !== first, 'Animation: frame did not advance');
  await toggle.click();
  check(await toggle.getAttribute('aria-label') === 'Play animation', 'Animation: pause control did not update');
  const paused = await snapshot();
  await page.waitForTimeout(180);
  check(await snapshot() === paused, 'Animation: frame advanced while paused');
  await toggle.click();
  await page.waitForTimeout(180);
  check(await snapshot() !== paused, 'Animation: play control did not resume');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await snapshot();
  await page.waitForTimeout(180);
  check(await snapshot() === reduced, 'Animation: reduced-motion preference was ignored');
  await page.reload({ waitUntil: 'networkidle' });
  check(await toggle.getAttribute('aria-label') === 'Play animation', 'Animation: reduced-motion default is not paused');
  await page.setViewportSize(viewports[1]);
  console.log('Checked animation, pause/resume and reduced-motion behavior');
}

async function inspectNoJavaScript(browser) {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: viewports[1] });
  const page = await context.newPage();
  observe(page);
  await page.goto(`${origin}${prefix}index.html`, { waitUntil: 'networkidle' });
  check(await page.locator('.motion-fallback').isVisible(), 'No JavaScript: animation fallback is hidden');
  check(await page.locator('.motion-toggle').isHidden(), 'No JavaScript: nonfunctional animation control is visible');
  for (const file of pages) {
    await page.goto(`${origin}${prefix}${file}`, { waitUntil: 'networkidle' });
    check(await page.locator('main').isVisible() && await page.locator('h1').isVisible(),
      `${file}: content unavailable without JavaScript`);
    check(await page.locator(`.top-nav a[href="${file}"][aria-current="page"]`).count() === 1,
      `${file}: current navigation missing without JavaScript`);
  }
  await page.locator('.top-nav a[href="art.html"]').click();
  check(page.url().endsWith('/art.html'), 'No JavaScript: navigation failed');
  const imageLink = page.locator('a[data-lightbox]').first();
  const original = new URL(await imageLink.getAttribute('href'), page.url()).href;
  await imageLink.click();
  await page.waitForURL(original);
  check(page.url() === original, 'No JavaScript: original image link failed');
  await page.goto(`${origin}${prefix}cv.html`, { waitUntil: 'networkidle' });
  check(await page.locator('[data-print]').isHidden(), 'No JavaScript: nonfunctional print button is visible');
  await context.close();
  console.log('Checked content, navigation and images without JavaScript');
}

async function inspectCertificates(page, screenshots) {
  await page.goto(`${origin}${prefix}certifications.html`, { waitUntil: 'networkidle' });
  const certificateLinks = page.locator('a[data-lightbox]');
  check(await certificateLinks.count() === 6, 'Certificates: expected six certificate previews');
  const dialog = page.locator('dialog.lightbox');
  for (let index = 0; index < await certificateLinks.count(); index += 1) {
    const link = certificateLinks.nth(index);
    const source = new URL(await link.getAttribute('href'), page.url()).href;
    await link.focus();
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'visible' });
    await dialog.locator('img').evaluate((image) => image.decode());
    check(await dialog.locator('img').getAttribute('src') === source,
      `Certificate ${index + 1}: modal preview does not match linked image`);
    check(await dialog.locator('.lightbox-count').innerText() === '1 / 1',
      `Certificate ${index + 1}: modal included an unrelated certificate`);
    check(await dialog.locator('.lightbox-prev').isHidden() && await dialog.locator('.lightbox-next').isHidden(),
      `Certificate ${index + 1}: single-image navigation controls are visible`);
    await page.keyboard.press('Tab');
    check(await dialog.locator('.lightbox-close').evaluate((button) => button === document.activeElement),
      `Certificate ${index + 1}: single-control Tab escaped modal`);
    await page.keyboard.press('ArrowRight');
    check(await dialog.locator('img').getAttribute('src') === source,
      `Certificate ${index + 1}: arrow key unexpectedly changed the image`);
    if (screenshots && index === 0) {
      await page.screenshot({ path: path.join(screenshots, 'certificate-modal-390.png') });
    }
    if (index === 0) await page.keyboard.press('Escape');
    else await dialog.locator('.lightbox-close').click();
    await dialog.waitFor({ state: 'hidden' });
    check(await link.evaluate((element) => element === document.activeElement),
      `Certificate ${index + 1}: closing did not restore focus`);
  }
  const pdfLinks = await page.locator('a[href$=".pdf"]').evaluateAll((links) => links.map((link) => link.href));
  check(pdfLinks.length === 6, 'Certificates: expected six direct PDF links');
  for (const href of pdfLinks) {
    const response = await page.request.get(href);
    check(response.ok(), `Certificate PDF did not load: ${href}`);
    check(response.headers()['content-type'] === 'application/pdf', `Certificate PDF has incorrect content type: ${href}`);
    check((await response.body()).subarray(0, 5).toString() === '%PDF-', `Certificate link is not a PDF file: ${href}`);
  }
  console.log('Checked all six certificate modals and PDF downloads');
}

async function inspectPrint(page, screenshots) {
  await page.goto(`${origin}${prefix}cv.html`, { waitUntil: 'networkidle' });
  check(await page.locator('[data-print]').isVisible(), 'CV: JavaScript print button is hidden');
  await page.evaluate(() => { window.print = () => { window.__printCalled = true; }; });
  await page.locator('[data-print]').click();
  check(await page.evaluate(() => window.__printCalled === true), 'CV: print button did not invoke browser print');
  await page.emulateMedia({ media: 'print' });
  check(await page.locator('.site-header').isHidden(), 'CV print: site navigation is still visible');
  check(await page.locator('[data-print]').isHidden(), 'CV print: print control is still visible');
  check(await page.locator('.cv-document').isVisible(), 'CV print: CV content is hidden');
  check(await page.locator('.cv-document').innerText().then((text) => text.includes('Christian Ågedal') && text.includes('Work experience')),
    'CV print: key CV text is missing');
  const exportCv = process.argv.includes('--export-cv');
  if (screenshots || exportCv) {
    // Keep portfolio links usable after the PDF leaves the local preview server.
    await page.evaluate(() => {
      const canonical = document.querySelector('link[rel="canonical"]').href;
      for (const link of document.querySelectorAll('.cv-document a[href]')) {
        link.href = new URL(link.getAttribute('href'), canonical).href;
      }
    });
    const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true });
    if (screenshots) fs.writeFileSync(path.join(screenshots, 'cv-print.pdf'), pdf);
    if (exportCv) fs.writeFileSync(path.join(root, 'assets', 'Christian-Agedal-CV.pdf'), pdf);
  }
  await page.emulateMedia({ media: 'screen' });
  console.log('Checked CV print behavior');
}

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const executablePath = process.env.BROWSER_PATH || (fs.existsSync(edgePath) ? edgePath : undefined);
  const screenshots = process.env.SCREENSHOT_DIR ? path.resolve(process.env.SCREENSHOT_DIR) : null;
  if (screenshots) fs.mkdirSync(screenshots, { recursive: true });
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    observe(page);
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const file of pages) {
        try { await inspectPage(page, file, viewport, screenshots); }
        catch (error) { check(false, `${file} at ${viewport.width}px: ${error.message}`); }
      }
    }
    await page.setViewportSize(viewports[1]);
    for (const inspection of [inspectAnimation, inspectLightbox, inspectCertificates, inspectPrint]) {
      try { await inspection(page, screenshots); }
      catch (error) { check(false, `${inspection.name}: ${error.message}`); }
    }
    await inspectNoJavaScript(browser);
    for (const href of localLinks) {
      check(new URL(href).pathname.startsWith(prefix), `Local link escapes GitHub Pages project prefix: ${href}`);
      const response = await context.request.get(href);
      check(response.ok(), `Broken local link: ${href} (${response.status()})`);
    }
    runtimeErrors.forEach((error) => check(false, error));
    await context.close();
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  if (failures.length) {
    console.error(`\n${failures.length} failures across ${checks} checks:\n- ${failures.join('\n- ')}`);
    process.exitCode = 1;
  } else {
    console.log(`\nPassed ${checks} checks across ${pages.length} pages at desktop, mobile and narrow mobile widths.`);
  }
}

main().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
