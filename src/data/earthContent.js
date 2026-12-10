import { marked } from 'marked';
import katex from 'katex';

const DEFAULT_MANIFEST = {
  layers: [
    'overview.md',
    'crust.md',
    'upper_mantle.md',
    'lower_mantle.md',
    'outer_core.md',
    'inner_core.md'
  ],
  sources: 'sources.md'
};

// Configure GFM Markdown renderer with safe external links
const mdRenderer = new marked.Renderer();
const baseLink = mdRenderer.link.bind(mdRenderer);
mdRenderer.link = function linkWithTarget(token) {
  const html = baseLink(token);
  if (typeof token?.href === 'string' && /^https?:\/\//i.test(token.href)) {
    return html.replace('<a ', '<a target="_blank" rel="noopener noreferrer" ');
  }
  return html;
};

marked.use({
  gfm: true,
  breaks: false,
  renderer: mdRenderer
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderKatexSafe(tex, displayMode) {
  const cleanTex = String(tex).trim();
  try {
    const html = katex.renderToString(cleanTex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore'
    });
    return displayMode ? `<div class="md-math-block">${html}</div>` : html;
  } catch (err) {
    console.warn('KaTeX fallback for expression:', cleanTex, err);
    return displayMode
      ? `<pre class="md-math-fallback"><code>${escapeHtml(cleanTex)}</code></pre>`
      : `<code class="md-math-fallback">${escapeHtml(cleanTex)}</code>`;
  }
}

/**
 * Renders Markdown + LaTeX math ($$...$$, \[...\], $...$, \(...\)).
 * Protects code blocks & LaTeX spans before Marked runs so _, *, and \ in math are never mangled.
 */
export function renderMarkdownWithLatex(markdownText, { inline = false } = {}) {
  if (!markdownText) return '';
  let text = String(markdownText).replace(/\r\n/g, '\n');

  const codeTokens = [];
  const mathSlots = [];
  const ESC_DOLLAR = '@@MD_ESC_DOLLAR@@';

  // 1. Protect fenced code blocks and inline code spans first
  if (!inline) {
    text = text.replace(/```[\s\S]*?```/g, (m) => {
      const idx = codeTokens.push(m) - 1;
      return `@@MD_CODE_${idx}@@`;
    });
  }
  text = text.replace(/`[^`\n]+`/g, (m) => {
    const idx = codeTokens.push(m) - 1;
    return `@@MD_CODE_${idx}@@`;
  });

  // 2. Protect escaped dollars
  text = text.replace(/\\\$/g, ESC_DOLLAR);

  // 3. Extract display math ($$...$$ and \[...\]) before inline math
  if (!inline) {
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      const slot = mathSlots.push(renderKatexSafe(expr, true)) - 1;
      return `\n\n<div class="md-math-slot" data-slot="${slot}"></div>\n\n`;
    });
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => {
      const slot = mathSlots.push(renderKatexSafe(expr, true)) - 1;
      return `\n\n<div class="md-math-slot" data-slot="${slot}"></div>\n\n`;
    });
  }

  // 4. Extract inline math (\(...\) and $...$)
  text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => {
    const slot = mathSlots.push(renderKatexSafe(expr, false)) - 1;
    return `<span class="md-math-slot" data-slot="${slot}"></span>`;
  });
  text = text.replace(/\$(?!\s)([^\$\n]*?\S)\$/g, (_, expr) => {
    const slot = mathSlots.push(renderKatexSafe(expr, false)) - 1;
    return `<span class="md-math-slot" data-slot="${slot}"></span>`;
  });

  // 5. Restore protected code spans so Marked renders them properly
  text = text.replace(/@@MD_CODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] ?? '');

  // 6. Parse Markdown
  let html = inline ? marked.parseInline(text) : marked.parse(text);

  // 7. Restore KaTeX slots & literal escaped dollars
  html = html.replace(/<div class="md-math-slot" data-slot="(\d+)"><\/div>/g, (_, i) => mathSlots[Number(i)] ?? '');
  html = html.replace(/<span class="md-math-slot" data-slot="(\d+)"><\/span>/g, (_, i) => mathSlots[Number(i)] ?? '');
  html = html.replaceAll(ESC_DOLLAR, '$');
  return html;
}

function parseYamlScalar(raw) {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    const inner = s.slice(1, -1);
    return s.startsWith('"')
      ? inner.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')
      : inner.replace(/''/g, "'");
  }
  return s;
}

/**
 * Parses clean YAML frontmatter + Markdown body without altering raw LaTeX backslashes
 * in unquoted or single-quoted scalar fields.
 */
export function parseFrontmatter(rawMarkdown) {
  const text = String(rawMarkdown || '').replace(/\r\n/g, '\n');
  const fmMatch = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fmMatch) {
    return { meta: {}, body: text.trim() };
  }

  const lines = fmMatch[1].split('\n');
  const body = fmMatch[2].trim();
  const meta = {};

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }

    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) {
      i += 1;
      continue;
    }

    const key = kv[1];
    const rest = kv[2].trim();

    if (rest === '|' || rest === '>') {
      const blockLines = [];
      i += 1;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        blockLines.push(lines[i].replace(/^ {2}/, ''));
        i += 1;
      }
      meta[key] = rest === '>'
        ? blockLines.join(' ').replace(/\s+/g, ' ').trim()
        : blockLines.join('\n').trim();
      continue;
    }

    if (rest === '') {
      // Parse array items (objects or scalar strings) indented below key
      const list = [];
      i += 1;
      while (i < lines.length) {
        const sub = lines[i];
        if (!sub.trim() || sub.trim().startsWith('#')) {
          i += 1;
          continue;
        }
        if (/^[A-Za-z0-9_]+:\s*/.test(sub)) break;

        const itemObj = sub.match(/^\s*-\s+([A-Za-z0-9_]+):\s*(.*)$/);
        if (itemObj) {
          const obj = { [itemObj[1]]: parseYamlScalar(itemObj[2]) };
          i += 1;
          while (i < lines.length) {
            const prop = lines[i].match(/^\s{4,}([A-Za-z0-9_]+):\s*(.*)$/);
            if (!prop) break;
            obj[prop[1]] = parseYamlScalar(prop[2]);
            i += 1;
          }
          list.push(obj);
          continue;
        }

        const itemStr = sub.match(/^\s*-\s+(.*)$/);
        if (itemStr) {
          list.push(parseYamlScalar(itemStr[1]));
          i += 1;
          continue;
        }
        i += 1;
      }
      meta[key] = list;
      continue;
    }

    meta[key] = parseYamlScalar(rest);
    i += 1;
  }

  return { meta, body };
}

export const EARTH_CONTENT = {
  loaded: false,
  layerOrder: ['overview', 'crust', 'upper_mantle', 'lower_mantle', 'outer_core', 'inner_core'],
  layersById: {},
  metaById: {},
  sourcesHtml: ''
};

async function fetchTextNoStore(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch Markdown asset (${res.status}): ${url}`);
  return res.text();
}

export async function loadEarthMarkdownContent(basePath = './content/earth') {
  let manifest = DEFAULT_MANIFEST;
  try {
    const manRes = await fetch(`${basePath}/manifest.json`, { cache: 'no-store' });
    if (manRes.ok) {
      const parsed = await manRes.json();
      if (Array.isArray(parsed?.layers) && parsed.layers.length > 0) {
        manifest = parsed;
      }
    }
  } catch (err) {
    console.warn('Using default Earth markdown manifest:', err);
  }

  const layerFiles = manifest.layers;
  const sourcesFile = manifest.sources || DEFAULT_MANIFEST.sources;

  const [layerTexts, sourcesText] = await Promise.all([
    Promise.all(layerFiles.map((file) => fetchTextNoStore(`${basePath}/${file}`))),
    fetchTextNoStore(`${basePath}/${sourcesFile}`).catch(() => '')
  ]);

  const layerOrder = [];
  const layersById = {};
  const metaById = {};

  layerFiles.forEach((filename, idx) => {
    const fallbackId = filename.replace(/\.md$/i, '');
    const { meta, body } = parseFrontmatter(layerTexts[idx]);
    const id = meta.id || fallbackId;
    const h1Match = !meta.title ? body.match(/^#\s+(.+)$/m) : null;
    const cleanBody = h1Match ? body.replace(/^#\s+.+\n+/, '') : body;

    const metrics = Array.isArray(meta.metrics)
      ? meta.metrics.map((m) => ({
          label: m.label || '',
          value: m.value || '',
          labelHtml: renderMarkdownWithLatex(m.label || '', { inline: true }),
          valueHtml: renderMarkdownWithLatex(m.value || '', { inline: true })
        }))
      : [];

    const color = meta.color || '#38bdf8';
    const tabLabel = meta.tabLabel || meta.title || id;
    const shortLabel = meta.shortLabel || tabLabel;
    const entry = {
      id,
      tabLabel,
      shortLabel,
      kicker: meta.kicker || `LAYER • ${id.toUpperCase()}`,
      title: meta.title || (h1Match ? h1Match[1].trim() : tabLabel),
      subtitle: meta.subtitle || '',
      color,
      segmentWidth: meta.segmentWidth || '20%',
      depthLabel: meta.depthLabel || '',
      sectionHeading: meta.sectionHeading !== undefined ? meta.sectionHeading : 'ข้อมูลเชิงลึกทางวิทยาศาสตร์',
      metrics,
      bodyMd: cleanBody,
      bodyHtml: renderMarkdownWithLatex(cleanBody, { inline: false }),
      didYouKnow: meta.didYouKnow || '',
      didYouKnowHtml: meta.didYouKnow ? renderMarkdownWithLatex(meta.didYouKnow, { inline: true }) : ''
    };

    layerOrder.push(id);
    layersById[id] = entry;
    metaById[id] = {
      nameTh: shortLabel,
      nameEn: entry.subtitle || id,
      color
    };
  });

  EARTH_CONTENT.loaded = true;
  EARTH_CONTENT.layerOrder = layerOrder;
  EARTH_CONTENT.layersById = layersById;
  EARTH_CONTENT.metaById = metaById;
  EARTH_CONTENT.sourcesHtml = sourcesText ? renderMarkdownWithLatex(sourcesText, { inline: false }) : '';

  return EARTH_CONTENT;
}
