import * as cheerio from "cheerio";

/**
 * Turns raw HTML into compact, model-friendly text while preserving tables
 * (fee and placement data usually live in tables) and useful internal links.
 */
export function cleanHtml(html: string, pageUrl: string) {
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim();
  const description = $('meta[name="description"]').attr("content")?.trim() ?? "";
  $("script, style, noscript, svg, iframe, form, header nav, footer, link, meta").remove();

  const tables: string[] = [];
  $("table").each((_, t) => {
    const rows: string[] = [];
    $(t)
      .find("tr")
      .each((__, tr) => {
        const cells = $(tr)
          .find("th,td")
          .map((___, c) => $(c).text().replace(/\s+/g, " ").trim())
          .get()
          .filter(Boolean);
        if (cells.length) rows.push(cells.join(" | "));
      });
    if (rows.length) tables.push(rows.join("\n"));
    $(t).replaceWith(`\n[TABLE ${tables.length}]\n`);
  });

  const root = $("main").length ? $("main") : $("body");
  const blocks: string[] = [];
  root.find("h1,h2,h3,h4,p,li,dt,dd,span,div").each((_, el) => {
    const $el = $(el);
    if ($el.children("p,li,div,h1,h2,h3,h4,table").length) return; // leaf-ish only
    const text = $el.text().replace(/\s+/g, " ").trim();
    if (text.length >= 3) blocks.push(/^h[1-4]$/i.test(el.tagName) ? `## ${text}` : text);
  });
  const deduped = blocks.filter((b, i) => b !== blocks[i - 1]);

  const base = new URL(pageUrl);
  const links = new Map<string, string>();
  $("a[href]").each((_, a) => {
    const text = $(a).text().replace(/\s+/g, " ").trim();
    const href = $(a).attr("href");
    if (!href || !text) return;
    try {
      const u = new URL(href, base);
      if (u.hostname === base.hostname && /fee|placement|admission|bca|course|program|scholarship|hostel|eligib/i.test(text + u.pathname)) {
        links.set(u.toString(), text.slice(0, 80));
      }
    } catch {
      /* ignore malformed links */
    }
  });

  const tableText = tables.map((t, i) => `[TABLE ${i + 1}]\n${t}`).join("\n\n");
  const text = `# ${title}\n${description}\n\n${deduped.join("\n")}\n\n${tableText}`.slice(0, 120_000);
  return {
    title,
    description,
    text,
    tableCount: tables.length,
    relevantLinks: [...links].slice(0, 25).map(([url, label]) => ({ url, label })),
  };
}
