import * as React from 'react';
import {
  BookOpen,
  Compass,
  Info,
  ListTree,
  MapPin,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { createParishSearcher, type SearchableParish } from '@/lib/search';
import { getReligionMeta } from '@/lib/religion';
import { getParishUrl } from '@/lib/url';
import { cn } from '@/lib/utils';

type ThemePreference = 'light' | 'dark' | 'system';

const NAV_LINKS = [
  { label: 'Інтерактивна мапа', href: '/', icon: MapPin },
  { label: 'Список парафій', href: '/hierarchy/', icon: ListTree },
  { label: 'Розширений пошук', href: '/search/', icon: Search },
  { label: 'Про проєкт', href: '/about/', icon: Info },
] as const;

function applyTheme(pref: ThemePreference): 'light' | 'dark' {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved: 'light' | 'dark' =
    pref === 'dark' || (pref === 'system' && prefersDark) ? 'dark' : 'light';
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = resolved;
  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute('content', pref === 'system' ? 'light dark' : resolved);
  }
  window.dispatchEvent(
    new CustomEvent('daro:theme-change', { detail: { theme: resolved } }),
  );
  return resolved;
}

interface HeaderActionsProps {
  currentPath: string;
}

export default function HeaderActions({ currentPath }: HeaderActionsProps) {
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [themePref, setThemePref] = React.useState<ThemePreference>('system');
  const [resolvedTheme, setResolvedTheme] = React.useState<'light' | 'dark'>('light');

  const [query, setQuery] = React.useState('');
  const [parishes, setParishes] = React.useState<SearchableParish[] | null>(null);
  const [loadingIndex, setLoadingIndex] = React.useState(false);
  const fetchStartedRef = React.useRef(false);

  // Sync theme preference on mount & react to OS theme changes
  React.useEffect(() => {
    try {
      const stored = (localStorage.getItem('daro-theme') as ThemePreference) || 'system';
      setThemePref(stored);
      setResolvedTheme(applyTheme(stored));
    } catch {
      setResolvedTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      try {
        const current = (localStorage.getItem('daro-theme') as ThemePreference) || 'system';
        if (current === 'system') {
          setResolvedTheme(applyTheme('system'));
        }
      } catch {
        // Ignore
      }
    };
    media.addEventListener('change', handleMediaChange);
    return () => media.removeEventListener('change', handleMediaChange);
  }, []);

  // Global ⌘K / Ctrl+K shortcut for quick archival navigation
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Lazy-load compact search index only when the Command Palette is opened
  React.useEffect(() => {
    if (!commandOpen || fetchStartedRef.current) return;
    fetchStartedRef.current = true;
    setLoadingIndex(true);

    fetch('/data/search-index.json')
      .then((res) => (res.ok ? res.json() : []))
      .then((data: SearchableParish[]) => {
        setParishes(data);
      })
      .catch(() => {
        fetchStartedRef.current = false;
        setParishes([]);
      })
      .finally(() => {
        setLoadingIndex(false);
      });
  }, [commandOpen]);

  const searcher = React.useMemo(
    () => (parishes ? createParishSearcher(parishes) : null),
    [parishes],
  );

  const quickResults = React.useMemo(() => {
    if (!parishes) return [];
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return parishes.filter((p) => p.digitizedCount > 0).slice(0, 6);
    }
    return searcher ? searcher(trimmed).slice(0, 10).map((r) => r.parish) : [];
  }, [parishes, query, searcher]);

  const handleThemeSelect = (next: ThemePreference) => {
    setThemePref(next);
    try {
      localStorage.setItem('daro-theme', next);
    } catch {
      // Ignore storage error
    }
    setResolvedTheme(applyTheme(next));
  };

  const navigate = (href: string) => {
    setCommandOpen(false);
    setSheetOpen(false);
    window.location.assign(href);
  };

  const isActive = (href: string) =>
    href === '/' ? currentPath === '/' : currentPath.startsWith(href);

  return (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      {/* Quick Search Trigger (⌘K) */}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCommandOpen(true)}
        className="size-9 rounded-lg px-0 text-muted-foreground hover:text-foreground sm:h-9 sm:w-auto sm:gap-2.5 sm:px-3"
        aria-label="Швидкий пошук парафій (Ctrl+K)"
      >
        <Search className="size-4" strokeWidth={1.75} />
        <span className="hidden text-sm font-normal sm:inline">Швидкий пошук</span>
        <span className="hidden items-center gap-0.5 lg:inline-flex" aria-hidden="true">
          <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1 font-mono text-[11px] font-medium text-muted-foreground">
            ⌘
          </kbd>
          <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1 font-mono text-[11px] font-medium text-muted-foreground">
            K
          </kbd>
        </span>
      </Button>

      {/* Theme Switcher */}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-9 rounded-lg text-muted-foreground hover:text-foreground"
              aria-label="Перемкнути тему оформлення"
            />
          }
        >
          {resolvedTheme === 'dark' ? (
            <Moon className="size-4" strokeWidth={1.75} />
          ) : (
            <Sun className="size-4" strokeWidth={1.75} />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Тема оформлення</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => handleThemeSelect('light')}>
              <Sun className="size-4" strokeWidth={1.75} />
              <span>Світла</span>
              {themePref === 'light' && (
                <span className="ml-auto size-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleThemeSelect('dark')}>
              <Moon className="size-4" strokeWidth={1.75} />
              <span>Темна</span>
              {themePref === 'dark' && (
                <span className="ml-auto size-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleThemeSelect('system')}>
              <Monitor className="size-4" strokeWidth={1.75} />
              <span>Системна</span>
              {themePref === 'system' && (
                <span className="ml-auto size-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Mobile Navigation Drawer */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-9 rounded-lg md:hidden"
              aria-label="Відкрити меню навігації"
            />
          }
        >
          <Menu className="size-5" strokeWidth={1.75} />
        </SheetTrigger>
        <SheetContent side="right" className="w-76">
          <SheetHeader className="border-b pb-4 pr-12">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.svg"
                alt=""
                width="32"
                height="32"
                className="size-8 shrink-0 rounded-lg"
              />
              <div className="min-w-0">
                <SheetTitle className="font-heading text-sm font-semibold leading-snug">
                  Каталог метричних книг
                </SheetTitle>
                <SheetDescription className="text-xs">
                  Державний архів Рівненської області
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <nav aria-label="Мобільна навігація" className="flex flex-col gap-1 px-2 pt-2">
            {NAV_LINKS.map(({ label, href, icon: Icon }) => {
              const active = isActive(href);
              return (
                <a
                  key={href}
                  href={href}
                  onClick={() => setSheetOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
                    active
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <Icon
                    className={cn(
                      'size-4 shrink-0',
                      active ? 'text-primary' : 'text-muted-foreground',
                    )}
                    strokeWidth={1.75}
                  />
                  <span>{label}</span>
                </a>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>

      {/* Global Command Palette (⌘K) */}
      <CommandDialog
        open={commandOpen}
        onOpenChange={setCommandOpen}
        title="Швидкий пошук парафій"
        description="Знайдіть парафію або населений пункт у каталозі ДАРО"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Назва села, містечка або парафії"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            {loadingIndex ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Завантаження каталогу…
              </div>
            ) : (
              <>
                <CommandEmpty>
                  Нічого не знайдено — спробуйте іншу назву населеного пункту
                </CommandEmpty>

                <CommandGroup
                  heading={
                    query.trim().length >= 2
                      ? `Знайдені парафії (${quickResults.length})`
                      : 'Парафії з онлайн-сканами'
                  }
                >
                  {quickResults.map((parish) => {
                    const meta = getReligionMeta(parish.religion);
                    return (
                      <CommandItem
                        key={parish.id}
                        value={parish.id}
                        onSelect={() => navigate(getParishUrl(parish.id))}
                        className="flex items-start gap-2.5 py-2"
                      >
                        <span className="mt-0.5 flex w-5 shrink-0 items-center justify-center">
                          <img
                            src={meta.markerIcon}
                            alt=""
                            width={14}
                            height={21}
                            className="h-5 w-auto object-contain"
                          />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate font-medium text-foreground">
                            {parish.title}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {parish.churchSettlement}
                            {parish.district ? ` · ${parish.district}` : ''} · {meta.label}
                          </span>
                        </div>
                        {parish.digitizedCount > 0 && (
                          <span className="shrink-0 font-mono text-xs tabular-nums text-scan-surface-fg">
                            {parish.digitizedCount} PDF
                          </span>
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>

                <CommandSeparator />

                <CommandGroup heading="Навігація">
                  <CommandItem value="nav-map" onSelect={() => navigate('/')}>
                    <Compass className="size-4 text-muted-foreground" strokeWidth={1.75} />
                    <span>Інтерактивна мапа парафій</span>
                  </CommandItem>
                  <CommandItem value="nav-hierarchy" onSelect={() => navigate('/hierarchy/')}>
                    <ListTree className="size-4 text-muted-foreground" strokeWidth={1.75} />
                    <span>Список парафій за поділом</span>
                  </CommandItem>
                  <CommandItem
                    value="nav-search"
                    onSelect={() =>
                      navigate(
                        query.trim()
                          ? `/search/?q=${encodeURIComponent(query.trim())}`
                          : '/search/',
                      )
                    }
                  >
                    <BookOpen className="size-4 text-muted-foreground" strokeWidth={1.75} />
                    <span>
                      {query.trim()
                        ? `Шукати «${query.trim()}» на сторінці пошуку`
                        : 'Відкрити розширений пошук'}
                    </span>
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </div>
  );
}
