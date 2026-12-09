export interface ParsedProductMetadata {
  nome: string;
  marca?: string;
  categoria?: string;
}

const BLOCKED_TITLE_PATTERNS = [
  /radware/i,
  /bot manager/i,
  /captcha/i,
  /cloudflare/i,
  /attention required/i,
  /just a moment/i,
  /access denied/i,
  /403 forbidden/i,
  /404 not found/i,
  /page not found/i,
  /p[aá]gina n[aã]o encontrada/i,
  /security verification/i,
  /robot check/i,
  /^busca(r)?(\s+por)?\b/i,
  /^pesquisa(r)?(\s+por)?\b/i,
  /^resultados?\s+(para|de|da|do)\b/i,
  /^voc[eê]\s+buscou\s+por\b/i,
  /^search(\s+results?)?(\s+for)?\b/i,
  /encontre aqui as melhores ofertas/i,
];

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local ranges
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }

  // IPv6 private / link-local
  if (host.includes(':')) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return true;
    }
  }

  // Must look like a public domain with at least one dot (or valid public IPv4)
  if (!host.includes('.')) return true;

  return false;
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (isPrivateOrUnsafeHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalizes a supplier website or search template (accepts "site.com.br" or "https://site.com.br/busca?q={codigo}").
 * Returns null when empty or unsafe.
 */
export function normalizeSupplierSiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  // Preserve {codigo}/{code} placeholder if provided in template
  const testTarget = withProto.replace(/\{(?:codigo|code)\}/gi, 'TESTE');
  if (!isSafePublicHttpUrl(testTarget)) return null;
  return withProto;
}

export function extractDomainLabel(rawUrl: string): string {
  const normalized = normalizeSupplierSiteUrl(rawUrl);
  if (!normalized) return rawUrl.trim();
  try {
    const parsed = new URL(normalized.replace(/\{(?:codigo|code)\}/gi, 'TESTE'));
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl.trim();
  }
}

export function buildSupplierSearchUrls(supplierSite: string, code: string): string[] {
  const normalized = normalizeSupplierSiteUrl(supplierSite);
  const cleanCode = code.trim();
  if (!normalized || !cleanCode) return [];

  const encoded = encodeURIComponent(cleanCode);
  if (/\{(?:codigo|code)\}/i.test(normalized)) {
    return [normalized.replace(/\{(?:codigo|code)\}/gi, encoded)];
  }

  const parsed = new URL(normalized);
  const origin = parsed.origin;
  const candidates = new Set<string>();

  // If user pasted a path with query param (e.g. https://loja.com/busca?q=), append code
  if (parsed.search && parsed.search.endsWith('=')) {
    candidates.add(`${normalized}${encoded}`);
  }

  candidates.add(`${origin}/busca?q=${encoded}`);
  candidates.add(`${origin}/search?q=${encoded}`);
  candidates.add(`${origin}/?s=${encoded}`);
  candidates.add(`${origin}/pesquisa?q=${encoded}`);
  candidates.add(`${origin}/produtos?q=${encoded}`);
  if (parsed.pathname && parsed.pathname !== '/') {
    candidates.add(`${origin}${parsed.pathname.replace(/\/+$/, '')}?q=${encoded}`);
  }

  return Array.from(candidates);
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

export function cleanLookupTitle(
  rawTitle: string,
  code = '',
  siteHostname = ''
): string {
  let text = decodeHtmlEntities(rawTitle.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';

  // Strip trailing store branding separated by | or - or —
  const parts = text.split(/\s+(?:\||—|–|-)\s+/);
  if (parts.length > 1) {
    const tail = parts[parts.length - 1].toLowerCase();
    const cleanHost = siteHostname.toLowerCase().replace(/^www\./, '');
    const hostRoot = cleanHost.split('.')[0] || '';
    if (
      (hostRoot && tail.includes(hostRoot)) ||
      tail.includes('loja') ||
      tail.includes('brasil') ||
      tail.includes('oficial') ||
      parts[parts.length - 1].length <= 32
    ) {
      text = parts.slice(0, -1).join(' - ').trim();
    }
  }

  if (!text || text.length < 3) return '';

  const cleanCode = code.trim().toLowerCase();
  if (cleanCode && text.toLowerCase() === cleanCode) return '';
  if (cleanCode && new RegExp(`^${cleanCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(na|no|em)\\s+`, 'i').test(text)) {
    return '';
  }

  for (const rx of BLOCKED_TITLE_PATTERNS) {
    if (rx.test(text)) return '';
  }

  return text;
}

function findProductInJsonLdNode(node: unknown): ParsedProductMetadata | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findProductInJsonLdNode(item);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof node !== 'object') return null;

  const obj = node as Record<string, unknown>;
  const rawType = obj['@type'];
  const types = Array.isArray(rawType) ? rawType : [rawType];
  const isProduct = types.some(
    (t) => typeof t === 'string' && t.toLowerCase().includes('product')
  );

  if (isProduct && typeof obj.name === 'string' && obj.name.trim().length >= 3) {
    const brandRaw = obj.brand;
    const marca =
      typeof brandRaw === 'string'
        ? brandRaw.trim()
        : brandRaw && typeof brandRaw === 'object' && typeof (brandRaw as Record<string, unknown>).name === 'string'
          ? String((brandRaw as Record<string, unknown>).name).trim()
          : undefined;
    const categoria = typeof obj.category === 'string' ? obj.category.trim() : undefined;
    return {
      nome: decodeHtmlEntities(obj.name).replace(/\s+/g, ' ').trim(),
      marca,
      categoria,
    };
  }

  // Check ItemList -> itemListElement[0].item
  if (Array.isArray(obj.itemListElement)) {
    for (const el of obj.itemListElement) {
      const hit = findProductInJsonLdNode(el);
      if (hit) return hit;
    }
  }
  if (obj.item) {
    const hit = findProductInJsonLdNode(obj.item);
    if (hit) return hit;
  }
  if (obj['@graph']) {
    const hit = findProductInJsonLdNode(obj['@graph']);
    if (hit) return hit;
  }

  return null;
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const rx1 = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const rx2 = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i'
  );
  return rx1.exec(html)?.[1] ?? rx2.exec(html)?.[1] ?? '';
}

export function extractProductNameFromHtml(
  html: string,
  sourceUrl = '',
  code = ''
): ParsedProductMetadata | null {
  if (!html) return null;

  let hostname = '';
  if (sourceUrl) {
    try {
      hostname = new URL(sourceUrl).hostname;
    } catch {
      hostname = '';
    }
  }

  // 1. JSON-LD structured Product data
  const jsonLdMatches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of jsonLdMatches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const product = findProductInJsonLdNode(parsed);
      if (product) {
        const cleanNome = cleanLookupTitle(product.nome, code, hostname);
        if (cleanNome) {
          return { ...product, nome: cleanNome };
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  // 2. OpenGraph / Twitter title
  const ogTitle =
    extractMetaContent(html, 'property', 'og:title') ||
    extractMetaContent(html, 'name', 'twitter:title');
  const cleanedOg = cleanLookupTitle(ogTitle, code, hostname);
  if (cleanedOg) {
    return { nome: cleanedOg };
  }

  // 3. Product-like headings (h1 or product title classes)
  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (h1Match) {
    const cleanedH1 = cleanLookupTitle(h1Match[1], code, hostname);
    if (cleanedH1) {
      return { nome: cleanedH1 };
    }
  }

  const cardTitleMatch =
    /<(?:a|h2|h3|span|div)[^>]*class=["'][^"']*(?:product[-_ ]?(?:name|title)|item[-_ ]?title|nome[-_ ]?produto)[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|h2|h3|span|div)>/i.exec(
      html
    );
  if (cardTitleMatch) {
    const cleanedCard = cleanLookupTitle(cardTitleMatch[1], code, hostname);
    if (cleanedCard) {
      return { nome: cleanedCard };
    }
  }

  // 4. Document <title>
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch) {
    const cleanedTitle = cleanLookupTitle(titleMatch[1], code, hostname);
    if (cleanedTitle) {
      return { nome: cleanedTitle };
    }
  }

  return null;
}

export function inferWarehouseCategory(
  productName: string,
  availableCategories: string[],
  rawCategory?: string
): string | undefined {
  const haystack = `${productName} ${rawCategory ?? ''}`.toLowerCase();
  if (!haystack.trim()) return undefined;

  const findCat = (keywords: string[], fallbackPrefix: string) => {
    const direct = availableCategories.find((c) =>
      c.toLowerCase().includes(fallbackPrefix.toLowerCase())
    );
    if (direct && keywords.some((kw) => haystack.includes(kw))) {
      return direct;
    }
    return undefined;
  };

  return (
    findCat(['luva', 'capacete', 'óculos', 'oculos', 'bota', 'botina', 'protetor', 'máscara', 'mascara', 'cinto', 'epi', 'respirador'], 'epi') ||
    findCat(['furadeira', 'parafusadeira', 'disco', 'esmerilhadeira', 'chave', 'martelo', 'alicate', 'serra', 'broca', 'trena', 'paquimetro', 'ferramenta'], 'ferramenta') ||
    findCat(['cabo', 'fio', 'disjuntor', 'tomada', 'interruptor', 'lâmpada', 'lampada', 'fita isolante', 'elétric', 'eletric', 'led', 'condulete'], 'elétr') ||
    findCat(['papel', 'sulfite', 'caneta', 'pasta', 'grampo', 'caderno', 'etiqueta', 'toner', 'escritório', 'escritorio'], 'escrit') ||
    findCat(['detergente', 'álcool', 'alcool', 'desinfetante', 'sabão', 'sabao', 'vassoura', 'pano', 'limpeza'], 'limpeza') ||
    findCat(['tubo', 'cano', 'registro', 'torneira', 'joelho', 'pvc', 'hidráulic', 'hidraulic'], 'hidr') ||
    findCat(['parafuso', 'porca', 'arruela', 'prego', 'rebite', 'fixa'], 'fixa')
  );
}
