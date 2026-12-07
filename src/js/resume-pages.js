// Splits a rendered one-column resume into A4 pages by measured height, so the on-screen
// preview, the page count and the printed PDF show the same page breaks.
// Blocks are moved, never reordered, so copied or extracted text stays in reading order.
// A section heading always stays with its first entry. An entry longer than the space left is
// split between bullets and carries on at the top of the next page as "Job title (continued)".
// Two Column is not paginated: its sidebar and main column cannot be split the same way.

const PAGE_RATIO = 297 / 210;
const NAME_MIN = 0.7; // a long name shrinks to fit one line, down to 70% of the template size

function measurer() {
  const box = document.createElement('div');
  box.className = 'rs-measure';
  box.setAttribute('aria-hidden', 'true');
  document.body.append(box);
  return box;
}

/** Shrink a name that does not fit on one line. Measured unscaled, so the result holds everywhere. */
function fitName(sheet) {
  const h1 = sheet.querySelector('.rs-head h1');
  if (!h1 || !h1.textContent.trim()) return;
  const room = h1.clientWidth;
  h1.style.whiteSpace = 'nowrap';
  const range = document.createRange();
  range.selectNodeContents(h1);
  const need = range.getBoundingClientRect().width;
  h1.style.whiteSpace = '';
  if (!room || need <= room + 1) return;
  const base = parseFloat(getComputedStyle(h1).fontSize);
  h1.style.fontSize = `${(base * Math.max(NAME_MIN, (room / need) * 0.98)).toFixed(2)}px`;
}

const listOf = (node) => (!node ? null : node.matches('ul.rs-bullets') ? node : node.querySelector(':scope > ul.rs-bullets'));

/** Copy of a block keeping only its first `count` list items (or dropping them when `fromEnd` is false). */
function keepItems(node, count, head) {
  const copy = node.cloneNode(true);
  [...listOf(copy).children].forEach((li, i) => { if (head ? i >= count : i < count) li.remove(); });
  return copy;
}

/** The part of an entry that moves to the next page: remaining bullets under "Title (continued)". */
function continuation(node, kept) {
  const rest = keepItems(node, kept, false);
  if (!rest.classList.contains('rs-entry')) return rest;
  const title = rest.querySelector(':scope > h3')?.textContent.trim();
  rest.querySelectorAll(':scope > h3, :scope > .rs-meta, :scope > .rs-when').forEach((el) => el.remove());
  const label = document.createElement('p');
  label.className = 'rs-cont';
  label.textContent = title ? `${title} (continued)` : 'Continued';
  rest.prepend(label);
  rest.classList.add('rs-entry-cont');
  return rest;
}

/** Flow units in page order: the header, then each section child (the heading rides with the first). */
function unitsOf(sheet) {
  const out = [];
  for (const child of [...sheet.children]) {
    if (!child.matches('section.rs-section')) { out.push({ section: null, head: null, node: child }); continue; }
    const kids = [...child.children];
    const head = kids[0]?.matches('h2') ? kids.shift() : null;
    if (!kids.length) { out.push({ section: child, head, node: null }); continue; }
    kids.forEach((node, i) => out.push({ section: child, head: i === 0 ? head : null, node }));
  }
  return out;
}

/**
 * Lay out a resume's markup as A4 pages. Returns the page elements, or null for a layout that
 * is not paginated (Two Column). Each page is a `.resume-sheet` with the template's classes.
 */
export function paginate(markup) {
  if (typeof document === 'undefined') return null;
  const box = measurer();
  try {
    box.innerHTML = markup;
    const sheet = box.firstElementChild;
    if (!sheet || !sheet.classList.contains('resume-sheet') || sheet.classList.contains('tpl-twocolumn')) return null;
    fitName(sheet);
    const units = unitsOf(sheet);
    const pages = [];
    const newPage = () => {
      const page = sheet.cloneNode(false);
      page.classList.add('rs-page', 'rs-measuring');
      box.append(page);
      pages.push(page);
      return page;
    };
    const full = (page) => page.scrollHeight > page.clientHeight + 1;
    let page = newPage();

    // Put a unit on the page. Returns what was added so it can be taken off again.
    const put = (unit, node = unit.node, head = unit.head) => {
      if (!unit.section) { page.append(node); return [node]; }
      let host = page.lastElementChild;
      const fresh = !host || host.__src !== unit.section;
      if (fresh) {
        host = unit.section.cloneNode(false);
        host.__src = unit.section;
        if (!head) host.classList.add('rs-section-cont');
        page.append(host);
      }
      if (head) host.append(head);
      if (node) host.append(node);
      return fresh ? [host] : [head, node].filter(Boolean);
    };
    const take = (added) => added.forEach((el) => el.remove());

    // Most list items of `unit` that fit on this page, keeping `min` on each side of the split.
    const fitCount = (unit, min) => {
      const n = listOf(unit.node).children.length;
      let lo = min;
      let hi = n - min;
      let best = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const added = put(unit, keepItems(unit.node, mid, true));
        const fits = !full(page);
        take(added);
        if (fits) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      return best;
    };

    const queue = units.slice();
    let guard = 0;
    while (queue.length && guard++ < 2000) {
      const unit = queue.shift();
      const added = put(unit);
      if (!full(page)) continue;
      take(added);
      const crowded = page.children.length > 0;
      const list = listOf(unit.node);
      const min = crowded ? 2 : 1;
      if (list && list.children.length >= min * 2) {
        const kept = fitCount(unit, min);
        if (kept) {
          put(unit, keepItems(unit.node, kept, true));
          queue.unshift({ section: unit.section, head: null, node: continuation(unit.node, kept) });
          page = newPage();
          continue;
        }
      }
      if (crowded) { queue.unshift(unit); page = newPage(); continue; }
      // Taller than a whole page and cannot be split: keep it whole; the page grows to fit.
      put(unit);
      if (queue.length) page = newPage();
    }
    while (pages.length > 1 && !pages.at(-1).children.length) pages.pop().remove();
    pages.forEach((p) => p.classList.remove('rs-measuring'));
    return pages;
  } finally {
    box.remove();
  }
}

/**
 * Show a resume as pages inside `host`, scaled to fit its width. Narrow hosts (phones) and
 * Two Column get the single flowing sheet instead. Returns the page count, or null when not paginated.
 */
export function renderPages(host, markup, { fit = true, minWidth = 600 } = {}) {
  if (!host) return null;
  if (minWidth && host.clientWidth && host.clientWidth < minWidth) { host.innerHTML = markup; return null; }
  const pages = paginate(markup);
  if (!pages) { host.innerHTML = markup; return null; }
  const stack = document.createElement('div');
  stack.className = 'rs-pages';
  stack.append(...pages);
  host.replaceChildren(stack);
  if (fit) {
    const cs = getComputedStyle(host);
    const room = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const width = pages[0].offsetWidth;
    if (width && room > 0 && room < width) stack.style.zoom = (room / width).toFixed(4);
  }
  return pages.length;
}

/** Page count of a single flowing sheet (used for Two Column, which is not paginated). */
export function estimatePages(sheet) {
  const width = sheet?.offsetWidth;
  if (!width) return 1;
  return Math.max(1, Math.ceil((sheet.scrollHeight - 2) / (width * PAGE_RATIO)));
}
