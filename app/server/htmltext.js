/* The page reader's view of an HTML page: its words, in order, as lines and tables. Nothing else.

   SECURITY.md section 5. A rink's page is data from a stranger, so:
   - No script is ever run and no DOM is built. This is a small tokenizer over the text.
   - The contents of <script>, <style>, <iframe>, <svg> and similar are dropped whole, unread.
   - Every tag's attributes are thrown away, so no link, form address or data-* value can reach the reader, and nothing
     found in a page is ever followed.
   - Hard caps on the input, the number of tags, tables, rows, cells and the length of any text, so a huge or hostile page
     costs a bounded amount of work. Every loop moves forward through the input. */

export const HTML_LIMITS = { chars: 2 * 1024 * 1024, tags: 200000, tables: 50, rows: 600, cells: 20, cellChars: 2000, lines: 20000, lineChars: 500 };

/* Dropped whole, with everything inside them. */
const SKIP = new Set(["script", "style", "noscript", "template", "iframe", "object", "embed", "svg", "math", "textarea", "select", "head", "title", "canvas", "video", "audio"]);
/* Tags that start a new line of text. */
const BLOCK = new Set([
  "p", "div", "br", "li", "ul", "ol", "dl", "dt", "dd", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "header", "footer",
  "main", "aside", "nav", "blockquote", "pre", "hr", "caption", "figure", "figcaption", "address", "form", "fieldset", "legend",
]);
const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "caption"]);

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', middot: "·", bull: "•", thinsp: " ", ensp: " ", emsp: " " };

/* Decodes the few entities a schedule uses. Unknown ones stay as written. Control characters, zero-width characters and
   direction overrides (which can make text read differently than it is) are removed. */
export function decodeText(s) {
  return String(s)
    .replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,8});/gi, (m, e) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ";
      }
      const v = NAMED[e.toLowerCase()];
      return v === undefined ? m : v;
    })
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, " ");
}

const clean = (s, max) => decodeText(s).replace(/\s+/g, " ").trim().slice(0, max);

/* Finds the end of a tag that starts at i ("<"), stepping over quoted attribute values. Returns the index after ">", or -1. */
function tagEnd(html, i) {
  let q = "";
  for (let j = i + 1; j < html.length; j++) {
    const c = html[j];
    if (q) {
      if (c === q) q = "";
    } else if (c === '"' || c === "'") q = c;
    else if (c === ">") return j + 1;
  }
  return -1;
}

/* Splits a page into tokens: { t: "text", v } and { t: "open" | "close", name }. Attributes are never kept. */
export function tokenize(html, limits = HTML_LIMITS) {
  const src = String(html);
  if (src.length > limits.chars) throw new Error("The page is too big to read.");
  const out = [];
  let i = 0;
  let tags = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt === -1) {
      out.push({ t: "text", v: src.slice(i) });
      break;
    }
    if (lt > i) out.push({ t: "text", v: src.slice(i, lt) });
    if (++tags > limits.tags) throw new Error("The page has too many tags to read.");
    if (src.startsWith("<!--", lt)) {
      const e = src.indexOf("-->", lt + 4);
      i = e === -1 ? src.length : e + 3;
      continue;
    }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]{0,30})/.exec(src.slice(lt, lt + 34));
    if (!m) {
      if (src[lt + 1] === "!" || src[lt + 1] === "?") {
        const e = src.indexOf(">", lt);
        i = e === -1 ? src.length : e + 1;
      } else {
        out.push({ t: "text", v: "<" });
        i = lt + 1;
      }
      continue;
    }
    const end = tagEnd(src, lt);
    if (end === -1) break; // an unfinished tag at the end: nothing after it is read
    const name = m[2].toLowerCase();
    i = end;
    if (m[1]) {
      out.push({ t: "close", name });
      continue;
    }
    if (SKIP.has(name) && src[end - 2] !== "/") {
      /* Skip to the matching close tag; with none, the rest of the page is dropped. */
      const re = new RegExp("</" + name + "[\\s/>]", "gi");
      re.lastIndex = end;
      const close = re.exec(src);
      const e = close ? src.indexOf(">", close.index) : -1;
      i = e === -1 ? src.length : e + 1;
      continue;
    }
    out.push({ t: "open", name });
  }
  return out;
}

/* The page as an ordered list of { type: "line", text, heading } and { type: "table", rows: [[cell lines...]] }.
   A table inside a table is flattened into the outer table's cell. */
export function pageParts(html, limits = HTML_LIMITS) {
  const parts = [];
  let line = "";
  let heading = false;
  let lines = 0;
  let tables = 0;
  /* While inside a table: */
  let table = null; // { rows }
  let depth = 0; // table nesting
  let row = null;
  let cell = null; // { lines: [], buf }

  const pushLine = () => {
    const text = clean(line, limits.lineChars);
    line = "";
    if (!text) return;
    if (++lines > limits.lines) throw new Error("The page has too much text to read.");
    parts.push({ type: "line", text, heading });
  };
  const cellBreak = () => {
    if (!cell) return;
    const text = clean(cell.buf, limits.lineChars);
    cell.buf = "";
    if (text && cell.size + text.length <= limits.cellChars) {
      cell.lines.push(text);
      cell.size += text.length;
    }
  };
  const endCell = () => {
    if (!cell) return;
    cellBreak();
    if (row && row.length < limits.cells) row.push(cell.lines);
    cell = null;
  };
  const endRow = () => {
    endCell();
    if (row && row.length && table.rows.length < limits.rows) table.rows.push(row);
    row = null;
  };

  for (const tok of tokenize(html, limits)) {
    if (tok.t === "text") {
      if (table) {
        if (cell) cell.buf += tok.v;
      } else line += tok.v;
      continue;
    }
    const { name } = tok;
    if (name === "table") {
      if (tok.t === "open") {
        if (!table) {
          pushLine();
          if (++tables > limits.tables) throw new Error("The page has too many tables to read.");
          table = { rows: [] };
          depth = 1;
        } else {
          depth++;
          cellBreak();
        }
      } else if (table) {
        if (depth > 1) {
          depth--;
          cellBreak();
        } else {
          endRow();
          parts.push({ type: "table", rows: table.rows });
          table = null;
          depth = 0;
        }
      }
      continue;
    }
    if (table) {
      if (depth > 1) {
        /* Inside a nested table everything is part of the outer cell, one line per inner cell or row. */
        if (["tr", "td", "th"].includes(name) || BLOCK.has(name)) cellBreak();
        continue;
      }
      if (name === "tr") {
        endRow();
        if (tok.t === "open") row = [];
      } else if (name === "td" || name === "th") {
        endCell();
        if (tok.t === "open") {
          if (!row) row = [];
          cell = { lines: [], buf: "", size: 0 };
        }
      } else if (name === "caption") {
        /* A caption is a heading for the table: it travels as a one-cell row of its own. */
        if (tok.t === "open") {
          endRow();
          row = [];
          cell = { lines: [], buf: "", size: 0 };
        } else endRow();
      } else if (BLOCK.has(name)) cellBreak();
      continue;
    }
    if (BLOCK.has(name)) {
      pushLine();
      heading = tok.t === "open" && HEADINGS.has(name);
    }
  }
  if (table) {
    endRow();
    parts.push({ type: "table", rows: table.rows });
  } else pushLine();
  return parts;
}
