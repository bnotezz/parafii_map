import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import {
    buildScrapeDoUrl,
    sanitizeText,
    validateArchiveHtml,
    parseScrapeDoError,
    smartFetchHtml,
    scrapeRivneArchive,
    scrapeJewArchive,
    ArchiveValidationError,
    RIVNE_MAIN_URL,
} from './scraper';

const VALID_MAIN_HTML = `
<html><body>
<div class="decision-files-wrapper">
<table>
  <tr><th>Номер опису</th><th>Анотація</th></tr>
  <tr><td>4</td><td><a href="ocifrovani-sprav?period=5&&fund=5&&annotation=6">Опис 4</a></td></tr>
</table>
</div>
</body></html>`;

const VALID_OPYS_HTML = `
<html><body>
<div class="decision-files-wrapper">
<table>
  <tr><td>1</td><td><a href="/upload/2021/test.pdf"><p>Метрична книга с. Тест</p></a></td></tr>
</table>
</div>
</body></html>`;

describe('Scraper utilities & Scrape.do client', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
        vi.restoreAllMocks();
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    describe('buildScrapeDoUrl', () => {
        it('uses HTTPS and WAF bypass defaults without render=true or session', () => {
            const urlStr = buildScrapeDoUrl('https://rv.archives.gov.ua/ocifrovani-sprav?period=5&fund=5', 'secret-token');
            const parsed = new URL(urlStr);

            expect(parsed.protocol).toBe('https:');
            expect(parsed.hostname).toBe('api.scrape.do');
            expect(parsed.searchParams.get('token')).toBe('secret-token');
            expect(parsed.searchParams.get('url')).toBe('https://rv.archives.gov.ua/ocifrovani-sprav?period=5&fund=5');
            expect(parsed.searchParams.get('timeout')).toBe('90000');
            expect(parsed.searchParams.get('retryTimeout')).toBe('45000');
            expect(parsed.searchParams.get('render')).toBeNull();
            expect(parsed.searchParams.get('session')).toBeNull();
            expect(parsed.searchParams.get('super')).toBeNull();
        });

        it('adds super=true and render params only when explicitly enabled', () => {
            const urlStr = buildScrapeDoUrl('https://example.com', 'secret-token', {
                superProxy: true,
                render: true,
                waitUntil: 'networkidle2',
                blockResources: false,
            });
            const parsed = new URL(urlStr);

            expect(parsed.searchParams.get('super')).toBe('true');
            expect(parsed.searchParams.get('render')).toBe('true');
            expect(parsed.searchParams.get('waitUntil')).toBe('networkidle2');
            expect(parsed.searchParams.get('blockResources')).toBe('false');
        });
    });

    describe('sanitizeText', () => {
        it('redacts raw secrets, URL-encoded secrets, and token query parameters', () => {
            const secret = 'abc+123/xyz=';
            const encoded = encodeURIComponent(secret);
            const raw = `Error calling https://api.scrape.do/?token=${encoded}&url=x with key ${secret}`;
            const cleaned = sanitizeText(raw, secret);

            expect(cleaned).not.toContain(secret);
            expect(cleaned).not.toContain(encoded);
            expect(cleaned).toContain('token=[REDACTED]');
            expect(cleaned).toContain('with key [REDACTED]');
        });
    });

    describe('validateArchiveHtml', () => {
        it('accepts HTML containing decision-files-wrapper', () => {
            expect(validateArchiveHtml(VALID_MAIN_HTML, RIVNE_MAIN_URL)).toBe(VALID_MAIN_HTML);
        });

        it('rejects Cloudflare challenge pages', () => {
            expect(() => validateArchiveHtml('<title>Attention Required! | Cloudflare</title>', RIVNE_MAIN_URL))
                .toThrowError(ArchiveValidationError);
            expect(() => validateArchiveHtml('<html>Just a moment...</html>', RIVNE_MAIN_URL))
                .toThrowError(ArchiveValidationError);
        });

        it('rejects access denied and missing marker pages', () => {
            expect(() => validateArchiveHtml('<html>403 Forbidden</html>', RIVNE_MAIN_URL))
                .toThrowError(/Access denied/);
            expect(() => validateArchiveHtml('<html><body>Empty</body></html>', RIVNE_MAIN_URL))
                .toThrowError(/No results available/);
        });
    });

    describe('parseScrapeDoError', () => {
        it('extracts ErrorType, Message, and super=true hint from 502 JSON', () => {
            const payload = JSON.stringify({
                StatusCode: 502,
                ErrorCode: 90,
                ErrorType: 'ROTATION_FAILED',
                Message: ['Request failed and not charged. Please try again.'],
                PossibleCauses: ['Try super=true to route through residential/mobile proxies'],
            });
            const err = parseScrapeDoError(502, payload, 'my-secret');

            expect(err.status).toBe(502);
            expect(err.retryable).toBe(true);
            expect(err.suggestSuper).toBe(true);
            expect(err.errorType).toBe('ROTATION_FAILED');
            expect(err.message).toContain('ROTATION_FAILED');
        });

        it('marks 401 unauthorized as non-retryable and redacts token', () => {
            const err = parseScrapeDoError(401, 'Invalid token my-secret', 'my-secret');
            expect(err.status).toBe(401);
            expect(err.retryable).toBe(false);
            expect(err.message).not.toContain('my-secret');
            expect(err.message).toContain('[REDACTED]');
        });
    });

    describe('smartFetchHtml', () => {
        it('returns direct fetch HTML when unblocked without calling Scrape.do', async () => {
            const fetchMock = vi.fn().mockResolvedValue(new Response(VALID_MAIN_HTML, { status: 200 }));
            globalThis.fetch = fetchMock as unknown as typeof fetch;

            const html = await smartFetchHtml(RIVNE_MAIN_URL, { token: 'tok', retryDelayMs: 0 });
            expect(html).toBe(VALID_MAIN_HTML);
            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(String(fetchMock.mock.calls[0][0])).toBe(RIVNE_MAIN_URL);
        });

        it('falls back to Scrape.do without render=true after direct 403', async () => {
            const fetchMock = vi.fn()
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403, statusText: 'Forbidden' }))
                .mockResolvedValueOnce(new Response(VALID_MAIN_HTML, { status: 200 }));
            globalThis.fetch = fetchMock as unknown as typeof fetch;

            const html = await smartFetchHtml(RIVNE_MAIN_URL, { token: 'tok', retryDelayMs: 0 });
            expect(html).toBe(VALID_MAIN_HTML);
            expect(fetchMock).toHaveBeenCalledTimes(2);

            const scrapeDoReq = new URL(String(fetchMock.mock.calls[1][0]));
            expect(scrapeDoReq.hostname).toBe('api.scrape.do');
            expect(scrapeDoReq.protocol).toBe('https:');
            expect(scrapeDoReq.searchParams.get('render')).toBeNull();
        });

        it('escalates to super=true when Scrape.do 502 suggests super=true', async () => {
            const hint502 = JSON.stringify({
                StatusCode: 502,
                ErrorType: 'ROTATION_FAILED',
                Message: ['Request failed and not charged.'],
                PossibleCauses: ['Try super=true to route through residential/mobile proxies'],
            });
            const fetchMock = vi.fn()
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response(hint502, { status: 502 }))
                .mockResolvedValueOnce(new Response(VALID_MAIN_HTML, { status: 200 }));
            globalThis.fetch = fetchMock as unknown as typeof fetch;

            const html = await smartFetchHtml(RIVNE_MAIN_URL, { token: 'tok', retryDelayMs: 0 });
            expect(html).toBe(VALID_MAIN_HTML);
            expect(fetchMock).toHaveBeenCalledTimes(3);

            const retryUrl = new URL(String(fetchMock.mock.calls[2][0]));
            expect(retryUrl.searchParams.get('super')).toBe('true');
            expect(retryUrl.searchParams.get('render')).toBeNull();
        });

        it('escalates to render=true only if 200 HTML lacks decision-files-wrapper', async () => {
            const fetchMock = vi.fn()
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response('<html><body>Loading JS...</body></html>', { status: 200 }))
                .mockResolvedValueOnce(new Response(VALID_MAIN_HTML, { status: 200 }));
            globalThis.fetch = fetchMock as unknown as typeof fetch;

            const html = await smartFetchHtml(RIVNE_MAIN_URL, { token: 'tok', retryDelayMs: 0 });
            expect(html).toBe(VALID_MAIN_HTML);

            const retryUrl = new URL(String(fetchMock.mock.calls[2][0]));
            expect(retryUrl.searchParams.get('render')).toBe('true');
        });

        it('does not retry non-retryable 401 responses and never leaks token', async () => {
            const secret = 'super-secret-token-123';
            const fetchMock = vi.fn()
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response(`Unauthorized token ${secret}`, { status: 401 }));
            globalThis.fetch = fetchMock as unknown as typeof fetch;

            let thrown: unknown;
            try {
                await smartFetchHtml(RIVNE_MAIN_URL, { token: secret, retryDelayMs: 0, retries: 3 });
            } catch (err) {
                thrown = err;
            }

            expect(thrown).toBeInstanceOf(Error);
            expect((thrown as Error).message).toMatch(/status 401/);
            expect((thrown as Error).message).not.toContain(secret);
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });
    });

    describe('scrapeRivneArchive & scrapeJewArchive persistence', () => {
        let tmpDir: string;

        beforeEach(async () => {
            tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'parafii-scraper-test-'));
        });

        afterEach(async () => {
            await fs.rm(tmpDir, { recursive: true, force: true });
        });

        it('redacts token in error.log when Rivne scraping fails', async () => {
            const secret = 'tok-secret-leak-check-999';
            const outputPath = path.join(tmpDir, 'fond_P720.json');
            const summaryPath = path.join(tmpDir, 'summary.txt');
            const errorLogPath = path.join(tmpDir, 'error.log');

            globalThis.fetch = vi.fn()
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockRejectedValue(new Error(`GET https://api.scrape.do/?token=${secret}&url=abc failed`)) as unknown as typeof fetch;

            await expect(
                scrapeRivneArchive({
                    outputPath,
                    summaryPath,
                    errorLogPath,
                    token: secret,
                    retryDelayMs: 0,
                })
            ).rejects.toThrow();

            const logContent = await fs.readFile(errorLogPath, 'utf-8');
            expect(logContent).toContain('[REDACTED]');
            expect(logContent).not.toContain(secret);
        });

        it('skips rewriting fond_P720.json when content is identical and saves when changed', async () => {
            const outputPath = path.join(tmpDir, 'fond_P720.json');
            const summaryPath = path.join(tmpDir, 'summary.txt');
            const errorLogPath = path.join(tmpDir, 'error.log');

            const fetchMock = vi.fn()
                // Run 1: main + subpage (via Scrape.do)
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response(VALID_MAIN_HTML, { status: 200 }))
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response(VALID_OPYS_HTML, { status: 200 }))
                // Run 2: identical pages
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response(VALID_MAIN_HTML, { status: 200 }))
                .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
                .mockResolvedValueOnce(new Response(VALID_OPYS_HTML, { status: 200 }));

            globalThis.fetch = fetchMock as unknown as typeof fetch;

            await scrapeRivneArchive({
                outputPath,
                summaryPath,
                errorLogPath,
                token: 'test-token',
                retryDelayMs: 0,
            });

            const saved = JSON.parse(await fs.readFile(outputPath, 'utf-8'));
            expect(saved).toHaveLength(1);
            expect(saved[0].sprava).toBe('1');
            expect(await fs.readFile(summaryPath, 'utf-8')).toContain('Rivne Archive Updated');

            // Reset summary and verify second run detects identical content (regression check for oldCasesCount === newCasesData.length bug)
            await fs.rm(summaryPath, { force: true });
            await scrapeRivneArchive({
                outputPath,
                summaryPath,
                errorLogPath,
                token: 'test-token',
                retryDelayMs: 0,
            });

            expect(await fs.readFile(summaryPath, 'utf-8')).toContain('Rivne Archive: No changes');
        });

        it('updates jewarchive.json even if record count stays the same when fields change', async () => {
            const outputPath = path.join(tmpDir, 'jewarchive.json');
            const summaryPath = path.join(tmpDir, 'summary.txt');
            const errorLogPath = path.join(tmpDir, 'error.log');

            const existing = [
                {
                    name: '100-1-5-a.pdf',
                    fond: '100',
                    opys: '1',
                    sprava: '5-a',
                    size: 100,
                    url: 'https://jewarchive.cdn.express/spravy/100-1-5-a.pdf',
                },
            ];
            await fs.writeFile(outputPath, JSON.stringify(existing, null, 2), 'utf-8');

            const apiPayload = {
                status: true,
                data: [
                    {
                        name: '100-1-5-a.pdf',
                        path: '/spravy/100-1-5-a.pdf',
                        isDirectory: false,
                        size: 999,
                        uri: '/spravy/100-1-5-a.pdf',
                    },
                ],
            };

            globalThis.fetch = vi.fn().mockResolvedValueOnce(
                new Response(JSON.stringify(apiPayload), { status: 200 })
            ) as unknown as typeof fetch;

            await scrapeJewArchive({ outputPath, summaryPath, errorLogPath });

            const updated = JSON.parse(await fs.readFile(outputPath, 'utf-8'));
            expect(updated[0].size).toBe(999);
            expect(await fs.readFile(summaryPath, 'utf-8')).toContain('JewArchive Updated');
        });
    });
});
