import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import {
  buildSupplierSearchUrls,
  cleanLookupTitle,
  extractDomainLabel,
  extractProductNameFromHtml,
  isSafePublicHttpUrl,
  normalizeSupplierSiteUrl,
} from './src/utils/supplierLookupParser.ts';

interface LookupResponseBody {
  found: boolean;
  nome: string;
  marca?: string;
  categoriaSugerida?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  searchHintUrl?: string;
  reason: 'found' | 'not_found' | 'site_blocked' | 'invalid_code';
}

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
};

function getGeminiClient(): GoogleGenAI | null {
  const key = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function fetchTextLimited(
  url: string,
  timeoutMs = 6000,
  maxBytes = 512 * 1024
): Promise<{ ok: boolean; status: number; text: string; finalUrl: string; blocked: boolean }> {
  if (!isSafePublicHttpUrl(url)) {
    return { ok: false, status: 400, text: '', finalUrl: url, blocked: false };
  }
  try {
    const res = await fetch(url, {
      headers: BROWSER_HEADERS,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const finalUrl = res.url || url;
    if (!isSafePublicHttpUrl(finalUrl)) {
      return { ok: false, status: 403, text: '', finalUrl, blocked: true };
    }
    const rawText = await res.text();
    const text = rawText.length > maxBytes ? rawText.slice(0, maxBytes) : rawText;
    const blocked =
      res.status === 403 ||
      res.status === 429 ||
      /radware|bot manager|attention required|cloudflare|captcha/i.test(text.slice(0, 4000));
    return { ok: res.ok, status: res.status, text, finalUrl, blocked };
  } catch {
    return { ok: false, status: 0, text: '', finalUrl: url, blocked: false };
  }
}

async function lookupViaOpenFacts(code: string): Promise<LookupResponseBody | null> {
  const digits = code.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return null;

  const endpoints = [
    {
      url: `https://world.openproductsfacts.org/api/v2/product/${digits}.json`,
      label: 'Open Products Facts',
    },
    {
      url: `https://world.openfoodfacts.org/api/v2/product/${digits}.json`,
      label: 'Open Food Facts',
    },
    {
      url: `https://world.openbeautyfacts.org/api/v2/product/${digits}.json`,
      label: 'Open Beauty Facts',
    },
  ];

  const results = await Promise.all(
    endpoints.map(async (ep) => {
      const resp = await fetchTextLimited(ep.url, 4500, 128 * 1024);
      if (!resp.ok || !resp.text) return null;
      try {
        const json = JSON.parse(resp.text) as {
          status?: number;
          product?: {
            product_name_pt?: string;
            product_name?: string;
            generic_name_pt?: string;
            generic_name?: string;
            brands?: string;
            categories?: string;
          };
        };
        if (json.status !== 1 || !json.product) return null;
        const rawName =
          json.product.product_name_pt ||
          json.product.product_name ||
          json.product.generic_name_pt ||
          json.product.generic_name ||
          '';
        const cleaned = cleanLookupTitle(rawName, digits);
        if (!cleaned) return null;
        const brand = json.product.brands?.split(',')[0]?.trim();
        const nome =
          brand && !cleaned.toLowerCase().includes(brand.toLowerCase())
            ? `${cleaned} (${brand})`
            : cleaned;
        return {
          found: true,
          nome,
          marca: brand || undefined,
          categoriaSugerida: json.product.categories?.split(',')[0]?.trim() || undefined,
          sourceUrl: ep.url.replace('/api/v2/product/', '/product/').replace('.json', ''),
          sourceLabel: ep.label,
          reason: 'found' as const,
        };
      } catch {
        return null;
      }
    })
  );

  return results.find((item) => item !== null) ?? null;
}

function parseGeminiProductJson(rawText: string | undefined): {
  found?: boolean;
  nome?: string;
  marca?: string;
  categoria?: string;
} | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed)?.[1]?.trim() ?? trimmed;
  const firstBrace = fenced.indexOf('{');
  const lastBrace = fenced.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(fenced.slice(firstBrace, lastBrace + 1)) as {
      found?: boolean;
      nome?: string;
      marca?: string;
      categoria?: string;
    };
  } catch {
    return null;
  }
}

async function lookupViaGeminiGrounding(
  ai: GoogleGenAI,
  code: string,
  supplierSite?: string,
  supplierName?: string,
  useUrlContext = false
): Promise<LookupResponseBody | null> {
  const domain = supplierSite ? extractDomainLabel(supplierSite) : '';
  const scopeText = domain
    ? `Busque prioritariamente no site do fornecedor (${domain}${supplierName ? ` - ${supplierName}` : ''}) usando consulta direcionada ao domínio.`
    : 'Busque o produto correspondente em sites oficiais de fornecedores, fabricantes ou catálogos técnicos no Brasil.';

  const prompt = useUrlContext
    ? `Acesse a URL do fornecedor "${code}" e extraia o nome oficial do material/produto, marca e categoria.`
    : `Identifique o nome comercial exato do produto/material para o código "${code}". ${scopeText}
Responda APENAS com um objeto JSON válido (sem markdown extra) no formato:
{"found": true/false, "nome": "nome exato do produto em português", "marca": "marca ou fabricante opcional", "categoria": "categoria opcional"}.
Se não tiver certeza ou não encontrar o código correspondente ao produto real, retorne {"found": false, "nome": ""}.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: useUrlContext ? [{ urlContext: {} }] : [{ googleSearch: {} }],
      },
    });

    const parsed = parseGeminiProductJson(response.text);
    const cleanedName = parsed?.found && parsed?.nome ? cleanLookupTitle(parsed.nome, code, domain) : '';
    if (!cleanedName) return null;

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks as
      | Array<{ web?: { uri?: string; title?: string } }>
      | undefined;
    const firstWeb = chunks?.find((c) => c.web?.uri)?.web;

    return {
      found: true,
      nome: cleanedName,
      marca: parsed?.marca?.trim() || undefined,
      categoriaSugerida: parsed?.categoria?.trim() || undefined,
      sourceUrl: firstWeb?.uri || (useUrlContext ? code : undefined),
      sourceLabel: domain || (firstWeb?.uri ? extractDomainLabel(firstWeb.uri) : 'Pesquisa Web'),
      reason: 'found',
    };
  } catch {
    return null;
  }
}

async function performProductLookup(params: {
  code: string;
  supplierSite?: string;
  supplierName?: string;
}): Promise<LookupResponseBody> {
  const rawCode = params.code.trim();
  const cleanSite = (params.supplierSite ?? '').trim();
  const cleanSupplierName = (params.supplierName ?? '').trim();
  if (!rawCode) {
    return { found: false, nome: '', reason: 'invalid_code' };
  }

  const ai = getGeminiClient();
  const searchCandidates = cleanSite ? buildSupplierSearchUrls(cleanSite, rawCode) : [];
  const primaryHintUrl =
    /^https?:\/\//i.test(rawCode) && isSafePublicHttpUrl(rawCode)
      ? rawCode
      : searchCandidates[0] ??
        `https://www.google.com/search?q=${encodeURIComponent(
          cleanSite ? `site:${extractDomainLabel(cleanSite)} "${rawCode}"` : `"${rawCode}"`
        )}`;

  // 1. If the scanned QR code itself is a direct supplier/product URL
  if (/^https?:\/\//i.test(rawCode)) {
    if (!isSafePublicHttpUrl(rawCode)) {
      return { found: false, nome: '', reason: 'invalid_code' };
    }
    const page = await fetchTextLimited(rawCode, 6500);
    if (page.ok && !page.blocked) {
      const parsed = extractProductNameFromHtml(page.text, page.finalUrl, rawCode);
      if (parsed?.nome) {
        return {
          found: true,
          nome: parsed.nome,
          marca: parsed.marca,
          categoriaSugerida: parsed.categoria,
          sourceUrl: page.finalUrl,
          sourceLabel: extractDomainLabel(page.finalUrl),
          reason: 'found',
        };
      }
    }
    if (ai) {
      const aiUrlResult = await lookupViaGeminiGrounding(ai, rawCode, rawCode, cleanSupplierName, true);
      if (aiUrlResult) return aiUrlResult;
    }
    if (page.blocked) {
      return {
        found: false,
        nome: '',
        searchHintUrl: rawCode,
        sourceLabel: extractDomainLabel(rawCode),
        reason: 'site_blocked',
      };
    }
  }

  // 2. If a supplier website is provided, query the supplier site directly
  let sawBlockedSupplierSite = false;
  if (cleanSite && normalizeSupplierSiteUrl(cleanSite)) {
    if (ai) {
      const aiSiteResult = await lookupViaGeminiGrounding(
        ai,
        rawCode,
        cleanSite,
        cleanSupplierName,
        false
      );
      if (aiSiteResult) return aiSiteResult;
    }

    for (const candidateUrl of searchCandidates.slice(0, 4)) {
      const page = await fetchTextLimited(candidateUrl, 5000);
      if (page.blocked) {
        sawBlockedSupplierSite = true;
        continue;
      }
      if (page.ok && page.text) {
        const parsed = extractProductNameFromHtml(page.text, page.finalUrl, rawCode);
        if (parsed?.nome) {
          return {
            found: true,
            nome: parsed.nome,
            marca: parsed.marca,
            categoriaSugerida: parsed.categoria,
            sourceUrl: page.finalUrl,
            sourceLabel: cleanSupplierName || extractDomainLabel(page.finalUrl),
            reason: 'found',
          };
        }
      }
    }
  }

  // 3. General Gemini Search Grounding (if available and no supplier hit yet)
  if (ai) {
    const aiWebResult = await lookupViaGeminiGrounding(ai, rawCode, undefined, undefined, false);
    if (aiWebResult) return aiWebResult;
  }

  // 4. Open public GTIN/EAN barcode registries fallback
  const openFactsResult = await lookupViaOpenFacts(rawCode);
  if (openFactsResult) return openFactsResult;

  return {
    found: false,
    nome: '',
    searchHintUrl: primaryHintUrl,
    sourceLabel: cleanSite ? extractDomainLabel(cleanSite) : undefined,
    reason: sawBlockedSupplierSite ? 'site_blocked' : 'not_found',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/lookup-product', async (req, res) => {
    const body = (req.body ?? {}) as {
      code?: unknown;
      supplierSite?: unknown;
      supplierName?: unknown;
    };
    const code = typeof body.code === 'string' ? body.code.trim().slice(0, 300) : '';
    const supplierSite =
      typeof body.supplierSite === 'string' ? body.supplierSite.trim().slice(0, 300) : '';
    const supplierName =
      typeof body.supplierName === 'string' ? body.supplierName.trim().slice(0, 120) : '';

    if (!code) {
      res.status(400).json({
        found: false,
        nome: '',
        reason: 'invalid_code',
      } satisfies LookupResponseBody);
      return;
    }

    const result = await performProductLookup({ code, supplierSite, supplierName });
    res.json(result);
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`R2T ALMOX.FSA server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
