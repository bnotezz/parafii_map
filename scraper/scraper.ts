import * as fs from 'fs/promises';
import * as path from 'path';
import { parseOpysList, parseCasesFromHtml, CaseEntry } from './parser';

export const RIVNE_MAIN_URL = "https://rv.archives.gov.ua/ocifrovani-sprav?period=5&fund=5";
export const JEWARCHIVE_API_URL = "https://jewarchive.cdn.express/~/api/directory?path=/spravy";
export const RIVNE_OUTPUT = path.resolve(__dirname, '../data/fond_P720.json');
export const JEWARCHIVE_OUTPUT = path.resolve(__dirname, '../data/jewarchive.json');

const SCRAPE_DO_API_BASE = "https://api.scrape.do/";
export const DEFAULT_SCRAPE_DO_TIMEOUT_MS = 90_000;
export const DEFAULT_SCRAPE_DO_RETRY_TIMEOUT_MS = 45_000;
export const CLIENT_SCRAPE_DO_TIMEOUT_MS = 105_000;
export const DIRECT_FETCH_TIMEOUT_MS = 20_000;
export const DEFAULT_MAX_CONCURRENT = 2;

// Файли для збору логів під Healthchecks.io
export const ERROR_LOG_PATH = path.resolve(__dirname, 'error.log');
export const SUMMARY_PATH = path.resolve(__dirname, 'summary.txt');

export interface ScrapeDoOptions {
    render?: boolean;
    superProxy?: boolean;
    timeoutMs?: number;
    retryTimeoutMs?: number;
    waitUntil?: string;
    blockResources?: boolean;
}

export interface SmartFetchOptions {
    retries?: number;
    token?: string;
    retryDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
}

export interface ScraperIOOptions {
    outputPath?: string;
    errorLogPath?: string;
    summaryPath?: string;
    token?: string;
    maxConcurrent?: number;
    retryDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
}

export class ArchiveValidationError extends Error {
    constructor(
        message: string,
        public readonly reason: 'challenge' | 'access_denied' | 'missing_content'
    ) {
        super(message);
        this.name = 'ArchiveValidationError';
    }
}

export class ScrapeDoHttpError extends Error {
    constructor(
        message: string,
        public readonly status: number,
        public readonly retryable: boolean,
        public readonly suggestSuper: boolean,
        public readonly errorType?: string
    ) {
        super(message);
        this.name = 'ScrapeDoHttpError';
    }
}

// ==========================================
// UTILS
// ==========================================

export function chunkArray<T>(array: T[], size: number): T[][] {
    const chunked: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
        chunked.push(array.slice(i, i + size));
    }
    return chunked;
}

export function sanitizeText(text: string, secret?: string): string {
    let sanitized = text.replace(/([?&]token=)[^&\s]+/gi, '$1[REDACTED]');
    if (secret) {
        sanitized = sanitized.split(secret).join('[REDACTED]');
        const encodedSecret = encodeURIComponent(secret);
        if (encodedSecret && encodedSecret !== secret) {
            sanitized = sanitized.split(encodedSecret).join('[REDACTED]');
        }
    }
    return sanitized;
}

const defaultSleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// Функція для логування критичних помилок
export async function logError(
    context: string,
    error: unknown,
    errorLogPath = ERROR_LOG_PATH,
    secret = process.env.SCRAPE_DO_TOKEN
) {
    const rawDetail = error instanceof Error ? (error.stack || error.message) : String(error);
    const safeDetail = sanitizeText(rawDetail, secret);
    const errorMessage = `[${new Date().toISOString()}] ❌ Error in ${context}:\n${safeDetail}\n\n`;
    await fs.appendFile(errorLogPath, errorMessage, 'utf-8');
}

// Функція для накопичення успішних метрик
export async function appendSummary(text: string, summaryPath = SUMMARY_PATH) {
    await fs.appendFile(summaryPath, text + "\n", 'utf-8');
}

// ==========================================
// 1. RIVNE ARCHIVE SCRAPER (Protected)
// ==========================================

export function validateArchiveHtml(body: string, url: string): string {
    if (
        body.includes('Just a moment...') ||
        body.includes('зачекайте') ||
        body.includes('Attention Required! | Cloudflare') ||
        body.includes('cf-challenge') ||
        body.includes('/cdn-cgi/challenge-platform')
    ) {
        throw new ArchiveValidationError(`Cloudflare challenge detected for ${url}`, 'challenge');
    }
    if (body.includes('Access Denied') || body.includes('403 Forbidden')) {
        throw new ArchiveValidationError(`Access denied for ${url}`, 'access_denied');
    }
    if (!body.includes('decision-files-wrapper')) {
        throw new ArchiveValidationError(`No results available for ${url}`, 'missing_content');
    }
    return body;
}

export async function fetchHTML(url: string): Promise<string> {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(DIRECT_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
    }
    const body = await response.text();
    return validateArchiveHtml(body, url);
}

export function buildScrapeDoUrl(
    targetUrl: string,
    token: string,
    options: ScrapeDoOptions = {}
): string {
    const apiUrl = new URL(SCRAPE_DO_API_BASE);
    apiUrl.searchParams.append("token", token);
    apiUrl.searchParams.append("url", targetUrl);
    apiUrl.searchParams.append("timeout", String(options.timeoutMs ?? DEFAULT_SCRAPE_DO_TIMEOUT_MS));
    apiUrl.searchParams.append("retryTimeout", String(options.retryTimeoutMs ?? DEFAULT_SCRAPE_DO_RETRY_TIMEOUT_MS));

    if (options.superProxy) {
        apiUrl.searchParams.append("super", "true");
    }

    if (options.render) {
        apiUrl.searchParams.append("render", "true");
        apiUrl.searchParams.append("waitUntil", options.waitUntil ?? "networkidle2");
        apiUrl.searchParams.append("blockResources", String(options.blockResources ?? false));
    }

    return apiUrl.toString();
}

export function parseScrapeDoError(status: number, rawBody: string, secret?: string): ScrapeDoHttpError {
    let errorType: string | undefined;
    let detail = "";
    let suggestSuper = false;

    try {
        const parsed = JSON.parse(rawBody);
        if (parsed && typeof parsed === 'object') {
            if (typeof parsed.ErrorType === 'string') {
                errorType = parsed.ErrorType;
            }
            const messages: string[] = Array.isArray(parsed.Message)
                ? parsed.Message.map(String)
                : typeof parsed.Message === 'string'
                    ? [parsed.Message]
                    : [];
            const causes: string[] = Array.isArray(parsed.PossibleCauses)
                ? parsed.PossibleCauses.map(String)
                : typeof parsed.PossibleCauses === 'string'
                    ? [parsed.PossibleCauses]
                    : [];

            const combinedHints = [...messages, ...causes].join(' ');
            suggestSuper = combinedHints.includes('super=true');
            detail = [messages[0], causes[0]].filter(Boolean).join(' | ');
        }
    } catch {
        detail = rawBody.trim().slice(0, 200);
    }

    const typePart = errorType ? ` (${errorType})` : '';
    const detailPart = detail ? `: ${detail}` : '';
    const safeMessage = sanitizeText(
        `Scrape.do API returned status ${status}${typePart}${detailPart}`,
        secret
    );
    const retryable = status === 429 || status >= 500 || (status === 400 && suggestSuper);

    return new ScrapeDoHttpError(safeMessage, status, retryable, suggestSuper, errorType);
}

// This function now just does ONE job: makes the request. No loops here.
export async function fetchFromScrapeDo(
    targetUrl: string,
    options: ScrapeDoOptions = {},
    token = process.env.SCRAPE_DO_TOKEN
): Promise<string> {
    if (!token) {
        throw new Error("SCRAPE_DO_TOKEN is not set.");
    }

    const requestUrl = buildScrapeDoUrl(targetUrl, token, options);
    let response: Response;
    try {
        response = await fetch(requestUrl, {
            signal: AbortSignal.timeout(CLIENT_SCRAPE_DO_TIMEOUT_MS),
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        throw new Error(sanitizeText(`Scrape.do request error: ${msg}`, token));
    }

    if (!response.ok) {
        const rawBody = await response.text().catch(() => "");
        throw parseScrapeDoError(response.status, rawBody, token);
    }

    return await response.text();
}

export async function smartFetchHtml(
    targetUrl: string,
    options: SmartFetchOptions = {}
): Promise<string> {
    const {
        retries = 3,
        token = process.env.SCRAPE_DO_TOKEN,
        retryDelayMs = 4000,
        sleep = defaultSleep,
    } = options;

    console.log(`\n🌐 Requesting: ${targetUrl}`);

    // Try simple direct fetch first (0 credits)
    try {
        const html = await fetchHTML(targetUrl);
        console.log(`   ⚡ Success with simple fetch!`);
        return html;
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        console.log(`   ⚠️ Simple fetch failed (${sanitizeText(msg, token)}). Falling back to Scrape.do...`);
    }

    if (!token) {
        throw new Error(`SCRAPE_DO_TOKEN is not set and direct fetch failed for ${targetUrl}`);
    }

    // Use Scrape.do WAF bypass (render=false, 1 credit) first: render=true skips background WAF bypass
    // and frequently fails with HTTP 502 on server-rendered Cloudflare-protected pages.
    let useSuperProxy = false;
    let useRender = false;
    let lastErrorMessage = "Unknown error";

    for (let i = 0; i < retries; i++) {
        try {
            const html = await fetchFromScrapeDo(
                targetUrl,
                { render: useRender, superProxy: useSuperProxy },
                token
            );
            validateArchiveHtml(html, targetUrl);

            console.log(`   ⚡ Success!`);
            return html;
        } catch (e: unknown) {
            const rawMsg = e instanceof Error ? e.message : String(e);
            lastErrorMessage = sanitizeText(rawMsg, token);

            if (e instanceof ScrapeDoHttpError && !e.retryable) {
                throw new Error(lastErrorMessage);
            }

            if (e instanceof ScrapeDoHttpError && e.suggestSuper) {
                useSuperProxy = true;
            } else if (e instanceof ArchiveValidationError && e.reason === 'missing_content') {
                useRender = true;
            } else if (i >= retries - 2 && !useSuperProxy) {
                // Escalate to residential/mobile proxies on the final retry if datacenter WAF bypass failed
                useSuperProxy = true;
            }

            console.log(`   ⚠️ Attempt ${i + 1}/${retries} failed (${lastErrorMessage}).${i < retries - 1 ? ' Retrying...' : ''}`);

            if (i < retries - 1 && retryDelayMs > 0) {
                await sleep(retryDelayMs * Math.pow(2, i));
            }
        }
    }

    throw new Error(`Scrape.do fetch failed after ${retries} attempts for ${targetUrl}: ${lastErrorMessage}`);
}

export async function scrapeRivneArchive(io: ScraperIOOptions = {}) {
    const outputPath = io.outputPath ?? RIVNE_OUTPUT;
    const errorLogPath = io.errorLogPath ?? ERROR_LOG_PATH;
    const summaryPath = io.summaryPath ?? SUMMARY_PATH;
    const token = io.token ?? process.env.SCRAPE_DO_TOKEN;
    const maxConcurrent = io.maxConcurrent ?? DEFAULT_MAX_CONCURRENT;
    const retryDelayMs = io.retryDelayMs ?? 4000;
    const sleep = io.sleep ?? defaultSleep;

    console.log("\n==========================================");
    console.log("🚀 Starting Rivne Archive Scraper...");
    console.log("==========================================");

    if (!token) {
        const errStr = "SCRAPE_DO_TOKEN is not set. Skipping Rivne scrape.";
        console.error(`❌ Error: ${errStr}`);
        await logError("Rivne Scraper Init", new Error(errStr), errorLogPath);
        return;
    }

    try {
        const mainHtml = await smartFetchHtml(RIVNE_MAIN_URL, { token, retryDelayMs, sleep });
        const opysList = parseOpysList(mainHtml, RIVNE_MAIN_URL);

        if (opysList.length === 0) {
            const errStr = "No opys entries found. Structure might have changed.";
            console.error(`❌ ${errStr}`);
            throw new Error(errStr);
        }

        const chunks = chunkArray(opysList, maxConcurrent);
        const allCasesNested: CaseEntry[][] = [];

        console.log(`\n📦 Processing ${opysList.length} subpages in ${chunks.length} batches (concurrency=${maxConcurrent})...`);

        for (const [index, chunk] of chunks.entries()) {
            console.log(`\n🔄 Batch ${index + 1}/${chunks.length}`);

            const chunkPromises = chunk.map(async (opys) => {
                const opysHtml = await smartFetchHtml(opys.opysUrl, { token, retryDelayMs, sleep });
                const pageCases = parseCasesFromHtml(opysHtml, opys.opysNumber, opys.opysUrl);
                console.log(`   ✅ Found ${pageCases.length} cases for opys ${opys.opysNumber}`);
                return pageCases;
            });

            const chunkResults = await Promise.all(chunkPromises);
            allCasesNested.push(...chunkResults);

            if (index < chunks.length - 1 && retryDelayMs > 0) {
                await sleep(1000);
            }
        }

        const newCases: CaseEntry[] = allCasesNested.flat();
        if (newCases.length === 0) {
            throw new Error("Parsed 0 Rivne archive cases across all opys pages. Aborting save to protect existing data.");
        }

        let oldCasesRaw = "";
        let oldCasesCount = 0;
        try {
            oldCasesRaw = await fs.readFile(outputPath, 'utf-8');
            const oldCases = JSON.parse(oldCasesRaw);
            if (Array.isArray(oldCases)) oldCasesCount = oldCases.length;
        } catch {
            // File might not exist yet
        }

        const newCasesData = JSON.stringify(newCases, null, 2);

        if (oldCasesRaw.trim() === newCasesData.trim()) {
            console.log(`\n⚪ Rivne data is identical (${newCases.length} records). Skipping save.`);
            await appendSummary(`📊 Rivne Archive: No changes. Identical records count: ${newCases.length}`, summaryPath);
        } else {
            await fs.mkdir(path.dirname(outputPath), { recursive: true });
            await fs.writeFile(outputPath, newCasesData, 'utf-8');
            console.log(`\n🎉 Rivne data saved! ${newCases.length} records to ${outputPath}`);

            const diff = newCases.length - oldCasesCount;
            await appendSummary(
                `📊 Rivne Archive Updated:\n   - Was: ${oldCasesCount} records\n   - Now: ${newCases.length} records\n   - Diff: ${diff > 0 ? '+' : ''}${diff}`,
                summaryPath
            );
        }
    } catch (error) {
        console.error("❌ Rivne scraping failed:", sanitizeText(error instanceof Error ? error.message : String(error), token));
        await logError("Rivne Scraper Core", error, errorLogPath, token);
        throw error; // Кидаємо виключення далі, щоб крок Actions зафейлився
    }
}

// ==========================================
// 2. JEWARCHIVE SCRAPER (Unprotected API)
// ==========================================

interface JewArchiveItem {
    name: string;
    path: string;
    isDirectory: boolean;
    size: number;
    uri: string;
    [key: string]: unknown;
}

export async function scrapeJewArchive(io: ScraperIOOptions = {}) {
    const outputPath = io.outputPath ?? JEWARCHIVE_OUTPUT;
    const errorLogPath = io.errorLogPath ?? ERROR_LOG_PATH;
    const summaryPath = io.summaryPath ?? SUMMARY_PATH;

    console.log("\n==========================================");
    console.log("🚀 Starting JewArchive API Fetcher...");
    console.log("==========================================");

    try {
        const response = await fetch(JEWARCHIVE_API_URL, {
            signal: AbortSignal.timeout(DIRECT_FETCH_TIMEOUT_MS),
        });
        if (!response.ok) {
            throw new Error(`JewArchive API failed with status ${response.status}`);
        }

        const json = await response.json();

        if (!json?.status || !Array.isArray(json.data)) {
            throw new Error("JewArchive returned unexpected JSON structure.");
        }

        const parsedData = json.data
            .filter((item: JewArchiveItem) => !item.isDirectory && typeof item.name === 'string' && item.name.endsWith('.pdf'))
            .map((item: JewArchiveItem) => {
                // Remove '.pdf' and split by '-'
                const nameWithoutExt = item.name.replace(/\.pdf$/i, '');
                const parts = nameWithoutExt.split('-');

                return {
                    name: item.name,
                    fond: parts[0] || "",
                    opys: parts[1] || "",
                    // If sprava has internal dashes (e.g., "1-a"), join the remaining parts
                    sprava: parts.slice(2).join('-') || "",
                    size: item.size,
                    url: `https://jewarchive.cdn.express${item.uri}`
                };
            });

        if (parsedData.length === 0) {
            throw new Error("Parsed 0 JewArchive records. Aborting save to protect existing data.");
        }

        let oldDataRaw = "";
        let oldDataCount = 0;
        try {
            oldDataRaw = await fs.readFile(outputPath, 'utf-8');
            const oldDataJson = JSON.parse(oldDataRaw);
            if (Array.isArray(oldDataJson)) oldDataCount = oldDataJson.length;
        } catch {
            // File might not exist yet
        }

        const newDataString = JSON.stringify(parsedData, null, 2);

        if (oldDataRaw.trim() === newDataString.trim()) {
            console.log(`\n⚪ JewArchive data is identical (${parsedData.length} records). Skipping save.`);
            await appendSummary(`📊 JewArchive: No changes. Identical records count: ${parsedData.length}`, summaryPath);
        } else {
            await fs.mkdir(path.dirname(outputPath), { recursive: true });
            await fs.writeFile(outputPath, newDataString, 'utf-8');
            console.log(`\n🎉 JewArchive data saved! ${parsedData.length} records to ${outputPath}`);

            const diff = parsedData.length - oldDataCount;
            await appendSummary(
                `📊 JewArchive Updated:\n   - Was: ${oldDataCount} records\n   - Now: ${parsedData.length} records\n   - Diff: ${diff > 0 ? '+' : ''}${diff}`,
                summaryPath
            );
        }
    } catch (error) {
        console.error("❌ JewArchive fetching failed:", error);
        await logError("JewArchive Fetcher", error, errorLogPath);
        throw error;
    }
}

// ==========================================
// MAIN RUNNER
// ==========================================

export async function runAllScrapers(io: ScraperIOOptions = {}) {
    const errorLogPath = io.errorLogPath ?? ERROR_LOG_PATH;
    const summaryPath = io.summaryPath ?? SUMMARY_PATH;

    try {
        // Очищаємо старі тимчасові файли
        await fs.rm(summaryPath, { force: true });
        await fs.rm(errorLogPath, { force: true });
        // Run sequentially so logs don't overlap wildly
        await scrapeJewArchive(io);
        await scrapeRivneArchive(io);
    } catch {
        // Якщо хоч один скрапер кинув помилку, завершуємо процес з кодом 1,
        // щоб GitHub Actions зрозумів, що сталась аварія.
        process.exit(1);
    }
}

if (require.main === module) {
    runAllScrapers();
}