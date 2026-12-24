# Візуалізація Каталогу метричних книг ДАРО

## Опис проекту

Цей проект призначений для візуалізації парафій з Каталогу метричних книг, збережених у ДАРО, на інтерактивній мапі. Початкова Ціль проекту – швидко визначати найближчі парафії до вказаного населеного пункту завдяки обробці даних з каталогу метричних книг та географічного покажчика.

Демо версія сайту https://daro-metric-map.pages.dev/

# Робота з данними Каталогу метричних книг

За допомогою скрипта `metric_catalog_parser.py` здійснюється парсинг PDF файлу (формат створено на основі docx, для покращення визначення номерів сторінок) та генерація файлу `catalog.json`, що містить список парафій із зазначенням їх метричних книг.

Каталог метричних книг та географічний показчик, взяті з сайту Державного архіву Рівненської області
https://rv.archives.gov.ua/dovidkovyj-aparat

## Географічний показчик

Далі треба знайти де ці парафії відобразити на мапі.
1. **Парсинг**  
   Скрипт `parse_settlements.py` обробляє файл «Географічний покажчик до населених пунктів», витягуючи список населених пунктів згаданих у каталозі та зберігаючи його у `parsed_settlements.json`.

2. **Пошук кодів**  
   За допомогою `find_koatuu_code.py` визначаються коди адміністративно-територіальних одиниць на основі вхідних даних з Перехідної таблиці з КОАТУУ на сучасний Кодифікатор, для населених пунктів знайдених на попередньому кроці.

3. **Детальна інформація**  
   Скрипт `find_settlements_details.py` шукає додаткові дані (наприклад, osm_id) для населених пунктів із файлу `ua-name-places.csv` (https://github.com/gontsa/ua-osm-names-of-places).

4. **Отримання координат**  
   Скрипт `settlements_geocoder.py` використовує Overpass API для отримання географічних координат, які зберігаються у файлі `settlements_locations.json`.

## Реальні координати парафій

Для того щоб парафії не накладались одна на одну на мапі (робота плагіну для цого мені не сподобалась), краще визначити реальні (приблизні) координати церков а не лише населений пунт. Для цього було виконано декілька ітерацій. Наприклад використано данні сайту http://decerkva.org.ua/ та ін. В результаті всі координати парафій  - різні. Для цього локації деяких парафій прописані у файлі - `locations_mapping.csv`

## Пошук локацій парафій

За допомогою скрипта `find_parafii_locations.py` здійснюється співставлення каталогу метричних книг із базою локацій, що результатом є файл `parafii_locations.json`.

## Експортуємо отримані результати

За допомогою скриптів `export_parafii_to_geojson.py` та `export_parafii_to_tree_view.py` отримуємо geojson файл для відображення парафій на мапі, та json файл - для відображення на сайті (за адміністративною розбивкою).

## Використані технології

- **Astro 7** — статична генерація ~511 сторінок (0 KB React JS на контентних сторінках, ізольовані острови інтерактивності, вбудований Fonts API та `@astrojs/sitemap`).
- **Cloudflare Workers (Static Assets)** — швидкий деплой на глобальний edge CDN без витрат Worker CPU, із підтримкою Preview URLs, `_headers`, `_redirects` та кастомної сторінки `404.html`.
- **MapLibre GL JS v6 + OpenFreeMap** — векторна WebGL-карта з кластеризацією, фільтрацією конфесій і підтримкою світлої/темної теми без API-ключів.
- **shadcn/ui v4 (Base UI) + Tailwind CSS v4** — сучасні доступні компоненти інтерфейсу та OKLCH дизайн-система.
- **Python + GeoJSON** — обробка, геокодування (Nominatim / Overpass) та експорт даних каталогу.

## Запуск процесу обробки даних

Для автоматизації всіх етапів обробки даних використовується скрипт `scripts/master.py`, який послідовно викликає всі необхідні процеси конвертації.

## Візуалізація та збірка (Astro 7 + Cloudflare Workers)

Для візуалізації даних створено повністю статичний вебпроєкт на **Astro 7** (`output: "static"` у [`astro.config.mjs`](./astro.config.mjs)) із деплоєм на **Cloudflare Workers Static Assets** ([`wrangler.jsonc`](./wrangler.jsonc)).

### Локальний запуск і перевірка

Потрібні **Node.js ≥ 22.22**, **pnpm** та **Python 3**:

```sh
pnpm install --frozen-lockfile
pnpm dev            # Локальний сервер розробки (Vite 8 + HMR)
pnpm check          # Сувора перевірка типів Astro / TypeScript
pnpm test           # Unit- та інтеграційні тести (Vitest + Zod 4)
pnpm build          # Експорт даних Python + статична збірка у dist/
pnpm preview:cf     # Локальний перегляд через Cloudflare Workers (wrangler dev)
```

Команда `pnpm build` автоматично запускає `prebuild` (`scripts/export_parafii_to_tree_view.py`, `scripts/export_parafii_to_geojson.py`) та формує статичний білд у `dist/`, включаючи `/data/parafii.geojson`, `/data/search-index.json`, `/sitemap-index.xml`, `/robots.txt`, `/manifest.webmanifest`, `404.html`, `_headers` та `_redirects`.

### Деплой на Cloudflare Workers (Workers Builds)

Конфігурація у [`wrangler.jsonc`](./wrangler.jsonc) вже налаштована для роботи без кастомного домену (`workers_dev: true`, `preview_urls: true`, `previews: {}`, `observability.enabled: true`, `assets.html_handling: "auto-trailing-slash"`, `assets.not_found_handling: "404-page"`), а заголовки безпеки/кешування та редіректи (`/sitemap.xml` → `/sitemap-index.xml`) задаються вручну у [`public/_headers`](./public/_headers) та [`public/_redirects`](./public/_redirects).

Для підключення автодеплою та PR Preview у **Cloudflare Dashboard**:
1. Перейдіть у **Compute (Workers & Pages) → Create application → Import a repository** та оберіть цей репозиторій.
2. Задайте команди збірки:
   - **Build command:** `pnpm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Preview command (для PR/гілок):** `npx wrangler preview`
3. У **Variables and Secrets (Build variables)** за потреби задайте:
   - `SITE_URL` — публічний URL воркера (наприклад `https://daro-metric-map.<subdomain>.workers.dev` або майбутній кастомний домен; за замовчуванням використовується `https://daro-metric-map.pages.dev`).
   - `PUBLIC_GA_ID` — ідентифікатор Google Analytics (опційно).

Для ручного деплою з термінала:
```sh
pnpm run deploy          # Продакшн-деплой
pnpm run deploy:preview  # Preview-деплой
```

> **Примітка щодо домену `daro-metric-map.pages.dev`:** Cloudflare Workers не прив’язується напряму до піддомену `*.pages.dev` (він працює на `*.workers.dev` або власному кастомному домені). Усі внутрішні маршрути (`/`, `/about/`, `/search/`, `/hierarchy/...`, `/parafia/[id]/`, `/data/parafii.geojson`, редіректи `/sitemap.xml` → `/sitemap-index.xml`) збережено 1-в-1. Щоб наявні закладки на `https://daro-metric-map.pages.dev/...` продовжили працювати після повного переходу на `*.workers.dev`, залиште старий проєкт Pages з одним правилом редіректу `/* https://daro-metric-map.<subdomain>.workers.dev/:splat 301` у `_redirects` або переведіть обидва на власний домен.


## Внесок

Всі внески до проекту вітаються! Для внесення змін, будь ласка, зробіть fork репозиторію та відкрийте pull request.

## Ліцензія

Цей проект ліцензовано під ліцензією MIT. Деталі знаходяться у файлі [LICENSE](./LICENSE).

---

## Автоматичний парсинг архівних даних (`scraper/`) та реєстр джерел сканів

Оновлення оцифрованих справ із сайту ДАРО (`data/fond_P720.json`) та JewArchive (`data/jewarchive.json`) виконується скриптом `scraper/scraper.ts` і запускається автоматично через GitHub Actions ([`.github/workflows/scrape.yml`](./.github/workflows/scrape.yml)) за розкладом (1-го та 15-го числа кожного місяця) або вручну (`workflow_dispatch`).

Усі джерела оцифрованих PDF-сканів підключаються **в одному місці** — у реєстрі [`src/lib/scan-sources.ts`](./src/lib/scan-sources.ts) (`SCAN_SOURCE_DEFINITIONS`). Щоб додати нове джерело сканів у майбутньому, достатньо додати Zod-схему у `src/lib/schemas.ts` та один запис у `SCAN_SOURCE_DEFINITIONS` — статистика на головній, фільтри на мапі й у пошуку, PDF-посилання на сторінках парафій та перелік джерел на `/about/` оновляться автоматично.

### Локальний запуск та тестування

```sh
npm ci --prefix scraper
npm test --prefix scraper
npm run typecheck --prefix scraper
```

Для запуску скрапера (потрібен `SCRAPE_DO_TOKEN` для обходу Cloudflare на `rv.archives.gov.ua`):

```sh
SCRAPE_DO_TOKEN=your_token npm start --prefix scraper
```

### Як працює обхід захисту та моніторинг

- Спочатку виконується прямий HTTP-запит із таймаутом.
- За наявності Cloudflare-захисту (`403` / challenge) скрапер перемикається на `https://api.scrape.do/` у режимі WAF bypass (без зайвого `render=true`, з `timeout=90000` і `retryTimeout=45000`), а при блокуванні або рекомендації API автоматично підвищує запит до `super=true` (резидентні/мобільні проксі).
- Секретні змінні середовища: `SCRAPE_DO_TOKEN` та `HEALTHCHECKS_ID` (у налаштуваннях GitHub Secrets). Токени автоматично маскуються у логах та `error.log`.

## Описи православних церков Волинської губернії (1806 р.)

До репозиторію додано структурований довідник [`data/church_descriptions_1806.json`](./data/church_descriptions_1806.json) для подальшого використання на сайті та мапі. Дані витягнуто з публічної мапи Google My Maps «Описи православних церков» (указ Волинської консисторії від 9 травня 1806 р.; справи зберігаються у ДАВоО, ДАРО, ДАТО, ДАХмО та ДАЖО).

Структура файлу (валідується Zod-схемою `ChurchDescriptionsDatasetSchema` у [`src/lib/schemas.ts`](./src/lib/schemas.ts) та тестами [`src/lib/church-descriptions.test.ts`](./src/lib/church-descriptions.test.ts)):

- `metadata` — посилання на першоджерело, історичний контекст, охоплення та зведена статистика;
- `records` — записи про православні описи, що відповідають наявним парафіям проєкту (`matched_parish`), а також інші населені пункти в межах сучасної Рівненської області (`affiliated_settlement_only` — села, що згадуються як приписні у каталозі, та `rivne_missing` — відсутні в каталозі);
- `otherConfessionSettlements` — населені пункти поза Рівненською областю, де в каталозі проєкту наявні лише неправославні парафії (для уникнення хибного зіставлення);
- `unidentifiedNotes` — нотатки про неідентифіковані справи духовних правлінь Рівненщини (Дубенського, Острозького та Рівненського).

## Правила для AI-агентів

Обов’язковий чекліст перевірок (залежності, тести, документація, security-перевірки, перевірка витоків токенів) та вимоги до створення гілок і PR описано у [AGENTS.md](./AGENTS.md).

