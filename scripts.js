// Optional enhancements: every page and image link also works without JavaScript.
(() => {
  'use strict';

  function setActiveNav() {
    const current = location.pathname.replace(/\/$/, '/index.html');
    document.querySelectorAll('.top-nav a').forEach((link) => {
      const destination = new URL(link.href, location.href);
      const active = destination.origin === location.origin &&
        destination.pathname.replace(/\/$/, '/index.html') === current;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function enablePrint() {
    document.querySelectorAll('[data-print]').forEach((button) => {
      button.hidden = false;
      button.addEventListener('click', () => window.print());
    });
  }

  function enableLightbox() {
    // Older browsers can still follow the links to the original images.
    if (typeof HTMLDialogElement === 'undefined' ||
        typeof HTMLDialogElement.prototype.showModal !== 'function') return;

    const links = [...document.querySelectorAll('a[data-lightbox]')];
    if (!links.length) return;
    links.forEach((link) => link.setAttribute('aria-haspopup', 'dialog'));

    const dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    dialog.setAttribute('aria-label', 'Image viewer');
    dialog.setAttribute('aria-describedby', 'lightbox-caption');

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'lightbox-close';
    close.textContent = 'Close';
    close.setAttribute('aria-label', 'Close image viewer');
    close.autofocus = true;

    const content = document.createElement('div');
    content.className = 'lightbox-content';
    const image = document.createElement('img');
    image.className = 'lightbox-image';
    image.decoding = 'async';
    const caption = document.createElement('p');
    caption.className = 'lightbox-caption';
    caption.id = 'lightbox-caption';
    content.append(image, caption);

    const controls = document.createElement('div');
    controls.className = 'lightbox-controls';
    const previous = document.createElement('button');
    previous.type = 'button';
    previous.className = 'lightbox-prev';
    previous.textContent = 'Previous';
    previous.setAttribute('aria-label', 'Previous image');
    const count = document.createElement('span');
    count.className = 'lightbox-count';
    count.setAttribute('role', 'status');
    count.setAttribute('aria-atomic', 'true');
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'lightbox-next';
    next.textContent = 'Next';
    next.setAttribute('aria-label', 'Next image');
    controls.append(previous, count, next);
    dialog.append(close, content, controls);
    document.body.append(dialog);

    let group = [];
    let index = 0;
    let opener = null;
    let savedRootOverflow = '';
    let savedBodyOverflow = '';

    function renderImage() {
      const link = group[index];
      const thumbnail = link.querySelector('img');
      const cardCaption = link.closest('figure, .art-card')
        ?.querySelector('figcaption, .art-caption')?.textContent.trim();
      image.alt = thumbnail?.alt || link.dataset.caption || cardCaption || 'Portfolio image';
      image.src = link.href;
      caption.textContent = link.dataset.caption || cardCaption || image.alt;
      count.textContent = `${index + 1} / ${group.length}`;
      previous.hidden = next.hidden = group.length < 2;
    }

    function moveImage(direction) {
      if (group.length < 2) return;
      index = (index + direction + group.length) % group.length;
      renderImage();
    }

    function openLightbox(link) {
      if (dialog.open) return;
      const gallery = link.closest('[data-gallery], .gallery, .art-grid');
      group = gallery
        ? [...gallery.querySelectorAll('a[data-lightbox]')]
        : [link];
      index = group.indexOf(link);
      opener = link;
      renderImage();
      savedRootOverflow = document.documentElement.style.overflow;
      savedBodyOverflow = document.body.style.overflow;
      dialog.showModal();
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      close.focus({ preventScroll: true });
    }

    links.forEach((link) => {
      link.addEventListener('click', (event) => {
        // Preserve opening original images in a new tab or window.
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
            event.metaKey || event.shiftKey || event.altKey) return;
        openLightbox(link);
        event.preventDefault();
      });
    });

    close.addEventListener('click', () => dialog.close());
    previous.addEventListener('click', () => moveImage(-1));
    next.addEventListener('click', () => moveImage(1));
    dialog.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Tab') {
        const buttons = [...dialog.querySelectorAll('button')]
          .filter((button) => !button.hidden && !button.disabled);
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        moveImage(event.key === 'ArrowLeft' ? -1 : 1);
      }
      // Escape and background inertness are provided by the native modal dialog.
    });

    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });

    dialog.addEventListener('close', () => {
      document.documentElement.style.overflow = savedRootOverflow;
      document.body.style.overflow = savedBodyOverflow;
      opener?.focus({ preventScroll: true });
    });
  }

  function init() {
    setActiveNav();
    enablePrint();
    enableLightbox();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
