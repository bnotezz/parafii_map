import * as React from 'react';
import {
  ArrowRight,
  BookOpen,
  Church,
  Crosshair,
  FileCheck2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { pluralUk } from '@/lib/format';
import {
  RELIGION_ORDER,
  RELIGIONS,
  getReligionMeta,
  type ReligionKey,
} from '@/lib/religion';
import { createParishSearcher, type SearchableParish } from '@/lib/search';
import { getParishUrl } from '@/lib/url';
import { cn } from '@/lib/utils';

const VALID_RELIGIONS = new Set<string>(RELIGION_ORDER);

function readInitialFilters(): {
  q: string;
  religions: ReligionKey[];
  onlyDigitized: boolean;
} {
  if (typeof window === 'undefined') {
    return { q: '', religions: [], onlyDigitized: false };
  }
  const params = new URLSearchParams(window.location.search);
  const q = params.get('q') ?? '';
  const relRaw = params.get('religion') ?? '';
  const religions = relRaw
    .split(',')
    .filter((r): r is ReligionKey => VALID_RELIGIONS.has(r));
  const onlyDigitized = params.get('digitized') === '1';
  return { q, religions, onlyDigitized };
}

export default function ParishSearch() {
  const [query, setQuery] = React.useState('');
  const [selectedReligions, setSelectedReligions] = React.useState<ReligionKey[]>([]);
  const [onlyDigitized, setOnlyDigitized] = React.useState(false);
  const [debouncedQuery, setDebouncedQuery] = React.useState('');

  const [parishes, setParishes] = React.useState<SearchableParish[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [hydrated, setHydrated] = React.useState(false);

  // Hydrate initial filters from URL on client mount
  React.useEffect(() => {
    const initial = readInitialFilters();
    setQuery(initial.q);
    setDebouncedQuery(initial.q);
    setSelectedReligions(initial.religions);
    setOnlyDigitized(initial.onlyDigitized);
    setHydrated(true);
  }, []);

  // Debounce search input
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Fetch compact pre-flattened index once
  React.useEffect(() => {
    const controller = new AbortController();
    fetch('/data/search-index.json', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: SearchableParish[]) => {
        setParishes(data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadError('Не вдалося завантажити індекс парафій. Спробуйте оновити сторінку.');
      })
      .finally(() => {
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  // Sync URL query params cleanly without page reload
  React.useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if (selectedReligions.length > 0) {
      params.set('religion', selectedReligions.join(','));
    }
    if (onlyDigitized) params.set('digitized', '1');
    const search = params.toString();
    const nextUrl = `${window.location.pathname}${search ? `?${search}` : ''}`;
    window.history.replaceState(null, '', nextUrl);
  }, [debouncedQuery, selectedReligions, onlyDigitized, hydrated]);

  const searcher = React.useMemo(
    () => createParishSearcher(parishes),
    [parishes],
  );

  const hasFilters = selectedReligions.length > 0 || onlyDigitized;
  const trimmedQuery = debouncedQuery.trim();
  const isQueryActive = trimmedQuery.length >= 2;

  const displayedParishes = React.useMemo(() => {
    if (isQueryActive) {
      return searcher(trimmedQuery, {
        religions: selectedReligions,
        onlyDigitized,
      }).map((r) => r.parish);
    }

    if (hasFilters) {
      const religionSet =
        selectedReligions.length > 0 ? new Set(selectedReligions) : null;
      return parishes
        .filter((p) => {
          if (religionSet && !religionSet.has(p.religion)) return false;
          if (onlyDigitized && p.digitizedCount === 0) return false;
          return true;
        })
        .sort((a, b) => a.title.localeCompare(b.title, 'uk'));
    }

    return [];
  }, [isQueryActive, hasFilters, searcher, trimmedQuery, selectedReligions, onlyDigitized, parishes]);

  const resetAll = () => {
    setQuery('');
    setDebouncedQuery('');
    setSelectedReligions([]);
    setOnlyDigitized(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header & Search Controls */}
      <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 text-center">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Пошук парафій
          </h1>
          <p className="text-base text-muted-foreground">
            Знайдіть парафію за історичною чи сучасною назвою населеного пункту,
            конфесією або наявністю онлайн-сканів ДАРО
          </p>
        </div>

        <div className="w-full max-w-xl">
          <InputGroup className="surface-panel h-11 rounded-lg bg-card">
            <InputGroupAddon align="inline-start">
              <Search className="size-4 text-muted-foreground" strokeWidth={1.75} />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Наприклад: Рівне, Острог, Бакорин, Дубно"
              aria-label="Пошук за назвою населеного пункту або парафії"
              className="text-base"
            />
            {query.length > 0 && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  onClick={() => setQuery('')}
                  aria-label="Очистити пошук"
                >
                  <X className="size-3.5" strokeWidth={1.75} />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>

          {query.trim().length === 1 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Введіть ще 1 символ для запуску пошуку
            </p>
          )}
        </div>

        {/* Confession & Digitized Filters */}
        <div className="flex w-full flex-col items-center gap-3">
          <ToggleGroup
            multiple
            value={selectedReligions}
            onValueChange={(vals) => setSelectedReligions(vals as ReligionKey[])}
            variant="outline"
            size="sm"
            className="flex flex-wrap justify-center gap-1.5"
            aria-label="Фільтр за конфесією"
          >
            {RELIGION_ORDER.map((key) => {
              const meta = RELIGIONS[key];
              return (
                <ToggleGroupItem
                  key={key}
                  value={key}
                  className="h-9 gap-2 rounded-lg px-3 text-xs"
                >
                  <img
                    src={meta.markerIcon}
                    alt=""
                    width={12}
                    height={18}
                    className="h-4.5 w-auto shrink-0 object-contain"
                  />
                  <span>{meta.label}</span>
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>

          <label className="inline-flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border bg-card px-3.5 text-xs font-medium text-foreground">
            <Switch
              checked={onlyDigitized}
              onCheckedChange={setOnlyDigitized}
              size="sm"
            />
            <FileCheck2 className="size-4 text-scan" strokeWidth={1.75} />
            <span>Лише парафії з онлайн-сканами ДАРО</span>
          </label>
        </div>
      </section>

      {/* Results Area */}
      <section aria-live="polite" className="flex flex-col gap-5">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="gap-3">
                <CardHeader>
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-4 w-2/5" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : loadError ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Search />
              </EmptyMedia>
              <EmptyTitle>Помилка завантаження</EmptyTitle>
              <EmptyDescription>{loadError}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : !isQueryActive && !hasFilters ? (
          <Empty className="border bg-card/60 py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BookOpen />
              </EmptyMedia>
              <EmptyTitle>
                Почніть пошук у каталозі ({pluralUk(parishes.length, 'парафія', 'парафії', 'парафій')})
              </EmptyTitle>
              <EmptyDescription>
                Введіть щонайменше 2 літери назви села чи містечка або скористайтеся фільтрами конфесій вище
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-wrap justify-center gap-2">
                {['Рівне', 'Острог', 'Дубно', 'Корець', 'Березне'].map((sample) => (
                  <Button
                    key={sample}
                    variant="outline"
                    size="sm"
                    className="rounded-lg"
                    onClick={() => setQuery(sample)}
                  >
                    {sample}
                  </Button>
                ))}
              </div>
            </EmptyContent>
          </Empty>
        ) : displayedParishes.length === 0 ? (
          <Empty className="border bg-card py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Search />
              </EmptyMedia>
              <EmptyTitle>Парафій не знайдено</EmptyTitle>
              <EmptyDescription>
                Спробуйте змінити пошуковий запит, перевірте правопис або скиньте активні фільтри
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" size="sm" className="rounded-lg" onClick={resetAll}>
                Скинути фільтри
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <p className="text-sm text-muted-foreground tabular-nums">
                Знайдено:{' '}
                <strong className="font-medium text-foreground">
                  {pluralUk(displayedParishes.length, 'парафія', 'парафії', 'парафій')}
                </strong>
              </p>
              {(query || hasFilters) && (
                <Button variant="ghost" size="xs" onClick={resetAll}>
                  Очистити все
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {displayedParishes.map((parish) => {
                const meta = getReligionMeta(parish.religion);
                const locationLine = [
                  parish.region,
                  parish.district,
                  parish.hromada,
                  parish.settlement,
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <Card
                    key={parish.id}
                    className="cv-auto surface-panel flex h-full flex-col justify-between rounded-xl transition-colors duration-150 hover:border-primary/35"
                  >
                    <CardHeader className="gap-3">
                      <div className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-secondary/60">
                          <img
                            src={meta.markerIcon}
                            alt=""
                            width={16}
                            height={24}
                            className="h-6 w-auto object-contain"
                          />
                        </span>
                        <CardTitle className="font-heading text-base font-medium leading-snug">
                          <a
                            href={getParishUrl(parish.id)}
                            className="transition-colors duration-150 hover:text-primary"
                          >
                            {parish.title}
                          </a>
                        </CardTitle>
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
                      {parish.churchSettlement && (
                        <div
                          className="flex items-center gap-2"
                          title={locationLine || parish.churchSettlement}
                        >
                          <Church className="size-4 shrink-0 opacity-75" strokeWidth={1.75} />
                          <span className="truncate">{parish.churchSettlement}</span>
                        </div>
                      )}
                      {parish.settlementsLine && (
                        <div
                          className="flex items-start gap-2"
                          title={parish.settlementsLine}
                        >
                          <MapPin className="mt-0.5 size-4 shrink-0 opacity-75" strokeWidth={1.75} />
                          <span className="line-clamp-2 text-xs leading-relaxed">
                            {parish.settlementsLine}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 tabular-nums">
                        <Badge
                          variant="outline"
                          className={cn('rounded-md text-xs font-medium', meta.badgeClass)}
                        >
                          {meta.label}
                        </Badge>
                        {parish.booksCount > 0 && (
                          <Badge variant="secondary" className="rounded-md font-mono text-xs">
                            {parish.booksCount} кн.
                          </Badge>
                        )}
                        {parish.digitizedCount > 0 && (
                          <Badge
                            variant="outline"
                            className="rounded-md border-scan/25 bg-scan-surface font-mono text-xs text-scan-surface-fg"
                          >
                            {parish.digitizedCount} PDF
                          </Badge>
                        )}
                      </div>
                    </CardContent>

                    <CardFooter className="justify-between gap-2 border-t pt-3">
                      {parish.coordinates ? (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="rounded-lg"
                          render={<a href={`/?focus=${encodeURIComponent(parish.id)}`} />}
                          nativeButton={false}
                        >
                          <Crosshair className="size-3.5" strokeWidth={1.75} />
                          <span>На мапі</span>
                        </Button>
                      ) : (
                        <span />
                      )}
                      <Button
                        size="sm"
                        className="rounded-lg"
                        render={<a href={getParishUrl(parish.id)} />}
                        nativeButton={false}
                      >
                        <span>Детальніше</span>
                        <ArrowRight className="size-3.5" strokeWidth={1.75} />
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
