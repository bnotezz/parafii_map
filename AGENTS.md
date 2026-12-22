# Правила роботи для AI-агентів (`AGENTS.md`)

Цей документ визначає обов’язкові стандарти розробки, перевірки якості, безпеки та процесу внесення змін у репозиторій `parafii_map`.

---

## 1. Git-процес та Pull Request (для remote-агентів)

1. **Окрема гілка для змін:**
   - **Заборонено** робити коміти чи пушити напряму в `main`.
   - Перед початком роботи над завданням створіть окрему гілку з описовою назвою (наприклад: `fix/scraper-gh-actions`, `feat/parish-filter`, `chore/update-deps`).
2. **Коміти:**
   - Після повного виконання й перевірки завершеного блоку змін зробіть чистий, логічний коміт (без тимчасових файлів та артефактів збірки).
3. **Pull Request на підтвердження:**
   - Remote-агент після коміту пушить зміни у віддалену гілку (`git push -u origin <branch>`) та створює Pull Request у `main` (`gh pr create`) на підтвердження користувачем.
   - В описі PR обов’язково вкажіть: суть змін, результати тестів, результати перевірки залежностей, security-перевірки та перевірки на витоки секретів.

---

## 2. Обов’язковий чекліст після кожного завершеного блоку змін

Перед тим як робити коміт, агент **обов’язково** виконує всі кроки нижче:

### 2.1. Перевірка та оновлення залежностей
- Перевірте стан залежностей у модулях, яких стосуються зміни (а також за потреби в корені проєкту):
  - Для основного вебзастосунку (Astro 7, менеджер пакетів — `pnpm`): `pnpm outdated` і `pnpm audit`
  - Для скрапера (`scraper/`, менеджер пакетів — `npm`): `npm outdated --prefix scraper` і `npm audit --prefix scraper`
  - Для Python-скриптів у `scripts/` — перевірте сумісність і відсутність зламаних імпортів.
- Оновіть застарілі/вразливі залежності в межах сумісних версій (з оновленням відповідного lock-файлу `pnpm-lock.yaml` або `scraper/package-lock.json`), якщо це не ламає збірку та тести.
- Якщо оновлення потребує breaking-змін (major version) — не форсуйте його без явного погодження або перевіреної повної працездатності.

### 2.2. Прогін існуючих тестів і збірки
- Обов’язково запустіть усі релевантні тести, перевірку типів і збірку:
  - Основний вебзастосунок (Astro 7 + Cloudflare Workers Static Assets):
    - `pnpm check` (`astro check` — сувора перевірка TypeScript і `.astro` шаблонів)
    - `pnpm test` (`vitest run` — unit- і data-валідаційні тести у `src/**/*.test.ts`)
    - `pnpm build` (включає `prebuild` Python-скрипти експорту та `astro build` у `dist/`)
  - Скрапер (`scraper/`):
    - `npm test --prefix scraper`
    - `npm run typecheck --prefix scraper`
    - `npm run build --prefix scraper`
- Усі тести та перевірка типів мають завершуватися без помилок.

### 2.3. Доповнення новими тестами
- Кожна нова функція, рефакторинг або виправлення багу має супроводжуватися новими unit- або інтеграційними тестами (у `src/**/*.test.ts` та/або `scraper/*.test.ts`).
- Тести не повинні робити реальних мережевих запитів або витрачати API-кредити — використовуйте моки (`vi.fn()`, фікстури `__mocks__/`, тимчасові директорії).

### 2.4. Оновлення опису та документації
- Оновіть `README.md`, профільні інструкції, коментарі у коді та опис конфігурацій/змінних середовища, якщо змінилась поведінка, команди запуску, архітектура або CI/CD workflow.
- Видаляйте або актуалізуйте застарілу документацію, що більше не відповідає кодовій базі.

### 2.5. Security-перевірки
- Виконайте аудит залежностей (`pnpm audit`, `npm audit --prefix scraper`) та переконайтесь у відсутності невиправлених критичних/високих вразливостей у зміненому контурі.
- Перевірте код на базові вимоги безпеки:
  - Використання `https://` замість `http://` для будь-яких API-запитів із токенами чи чутливими даними.
  - Наявність таймаутів (`AbortSignal.timeout`) на всіх зовнішніх HTTP-запитах.
  - Валідація відповідей зовнішніх API/HTML перед збереженням у `data/*.json`, а також Zod-валідація `data/*.json` у `src/lib/schemas.ts`.
  - Відсутність XSS (`innerHTML` у спливаючих вікнах карти тощо), небезпечного виконання шел-команд, зайвих прав у GitHub Actions (`permissions`) та коректність CSP/заголовків у `public/_headers`.

### 2.6. Перевірка витоків токенів та конфіденційної інформації
- Перед комітом перевірте `git status` і `git diff` (а також пошук за патернами секретів) на відсутність:
  - захардкоджених API-ключів, токенів (`SCRAPE_DO_TOKEN`, `HEALTHCHECKS_ID`, `GH_TOKEN`, паролів, приватних ключів);
  - файлів середовища (`.env*`, `.dev.vars`) або приватних логів;
  - виводу секретів або повних URL із токенами у `console.log`, `console.error`, `error.log`, `summary.txt` чи винятки;
  - випадкових тимчасових артефактів (`dist/`, `.astro/`, `.wrangler/`, `scraper/dist/`, `scraper/error.log`, `scraper/summary.txt`).

---

## 3. Agent Skills та політика сумісності браузерів

У репозиторії підключені стандартні Agent Skills у `.agents/skills/`:
- `modern-web-guidance` (Google Chrome / MDN Modern Web Guidance 1.0)
- `unslop` (Damir Sokolovsky `@heydamir`, CC BY 4.0 — аудит і полірування UI у 9 проходів)
- `astro-dev` (Astro 7 + Zod 4 + Tailwind CSS v4)
- `shadcn` (shadcn/ui v4 + Base UI)
- `frameworks-on-cloudflare`, `workers-best-practices`, `wrangler`, `web-perf` (Cloudflare Official Skills)

**Browser Support (для Modern Web Guidance):**
This project's Baseline target is **Baseline Widely available**. Allow **Newly available** and limited-availability features (such as `@view-transition`, Speculation Rules, `@container`, `content-visibility`) only as zero-dependency progressive enhancements with graceful degradation — do not add heavy polyfills.

---

## 4. Структура репозиторію (довідка)

- `src/pages/` — маршрути Astro 7 (статичні сторінки ієрархії, досьє парафій, головна мапа, пошук, про проєкт, `404.astro`) та статичні ендпоінти (`/data/parafii.geojson`, `/data/search-index.json`, `/robots.txt`, `/manifest.webmanifest`).
- `src/layouts/`, `src/components/` — базовий layout, нульовий-JS статичний UI (`.astro`), компоненти `shadcn/ui v4` (`src/components/ui/` на `@base-ui/react`) та ізольовані React-острови (`map/`, `search/`, `nav/`).
- `src/lib/` — Zod 4 схеми, єдиний реєстр джерел оцифрованих сканів (`scan-sources.ts`: ДАРО, JewArchive та майбутні джерела), build-time шар даних (`data.ts`), пошук (`Fuse.js`), транслітерація URL, Windows-1250 кодер та unit-тести (`*.test.ts`).
- `src/styles/global.css` — дизайн-система на Tailwind CSS v4 та OKLCH-токенах.
- `public/` — іконки, `og-image.png`, `_headers` та `_redirects` для Cloudflare Workers Static Assets.
- `wrangler.jsonc` — конфігурація Cloudflare Workers Static Assets (`workers_dev`, `preview_urls`, `previews`, `observability`, `assets`).
- `scripts/` — Python-скрипти підготовки, геокодування та експорту геоданих.
- `data/` — JSON/GeoJSON каталоги та довідники (включно з `fond_P720.json` і `jewarchive.json`, що автооновлюються через CI).
- `scraper/` — TypeScript-скрапер (`scraper.ts`, `parser.ts`) і тести на Vitest (`*.test.ts`).
- `.github/workflows/scrape.yml` — GitHub Actions workflow для регулярного запуску скрапера та автокоміту оновлених даних.
- `.agents/skills/` — підключені Agent Skills для AI-асистентів.
