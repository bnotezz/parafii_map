import * as React from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowRight,
  BookOpen,
  Check,
  FileCheck2,
  Filter,
  Layers,
  Link2,
  LocateFixed,
  MapPin,
  Maximize2,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ReligionIcon } from '@/components/icons/ReligionIcon';
import {
  RELIGION_ORDER,
  RELIGIONS,
  getReligionMeta,
  type ReligionKey,
} from '@/lib/religion';
import type { EnrichedGeoJson, EnrichedGeoJsonFeature } from '@/lib/data';
import { getParishUrl } from '@/lib/url';
import { cn } from '@/lib/utils';

type BasemapStyleId = 'liberty' | 'positron' | 'dark';

const BASEMAP_STYLES: Record<BasemapStyleId, { label: string; url: string }> = {
  liberty: {
    label: 'Детальна (Liberty)',
    url: 'https://tiles.openfreemap.org/styles/liberty',
  },
  positron: {
    label: 'Світла мінімальна (Positron)',
    url: 'https://tiles.openfreemap.org/styles/positron',
  },
  dark: {
    label: 'Темна (Dark)',
    url: 'https://tiles.openfreemap.org/styles/dark',
  },
};

const RIVNE_CENTER: [number, number] = [26.2513, 50.6196];
const SOURCE_ID = 'parishes-source';

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

function getInitialBasemap(): BasemapStyleId {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'liberty';
}

function computeBounds(features: EnrichedGeoJsonFeature[]): maplibregl.LngLatBounds | null {
  if (features.length === 0) return null;
  const bounds = new maplibregl.LngLatBounds();
  for (const f of features) {
    bounds.extend(f.geometry.coordinates);
  }
  return bounds;
}

interface ParishMapExplorerProps {
  className?: string;
}

export default function ParishMapExplorer({ className }: ParishMapExplorerProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<maplibregl.Map | null>(null);
  const hoverPopupRef = React.useRef<maplibregl.Popup | null>(null);

  const [webglSupported, setWebglSupported] = React.useState(true);
  const [mapReady, setMapReady] = React.useState(false);
  const [geoJson, setGeoJson] = React.useState<EnrichedGeoJson | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [basemap, setBasemap] = React.useState<BasemapStyleId>(getInitialBasemap);
  const userPickedBasemapRef = React.useRef(false);

  const [selectedReligions, setSelectedReligions] = React.useState<ReligionKey[]>([]);
  const [onlyDigitized, setOnlyDigitized] = React.useState(false);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [mapQuery, setMapQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);

  const [selectedParish, setSelectedParish] = React.useState<EnrichedGeoJsonFeature | null>(null);
  const [copiedLink, setCopiedLink] = React.useState(false);

  // Refs to read latest state inside MapLibre style/event callbacks without re-creating the map
  const filteredGeoJsonRef = React.useRef<EnrichedGeoJson>({
    type: 'FeatureCollection',
    features: [],
  });
  const selectedIdRef = React.useRef<string>('');
  const initialFocusHandledRef = React.useRef(false);

  // Filtered GeoJSON derived from religion & digitized filters
  const filteredFeatures = React.useMemo(() => {
    if (!geoJson) return [];
    const relSet =
      selectedReligions.length > 0 ? new Set(selectedReligions) : null;
    return geoJson.features.filter((f) => {
      if (relSet && !relSet.has(f.properties.religion)) return false;
      if (onlyDigitized && f.properties.digitizedCount === 0) return false;
      return true;
    });
  }, [geoJson, selectedReligions, onlyDigitized]);

  const filteredGeoJson = React.useMemo<EnrichedGeoJson>(
    () => ({ type: 'FeatureCollection', features: filteredFeatures }),
    [filteredFeatures],
  );
  filteredGeoJsonRef.current = filteredGeoJson;
  selectedIdRef.current = selectedParish?.properties.id ?? '';

  // Inline quick search matches on map
  const quickMatches = React.useMemo(() => {
    const q = mapQuery.trim().toLowerCase();
    if (q.length < 2 || !geoJson) return [];
    return geoJson.features
      .filter(
        (f) =>
          f.properties.churchSettlement.toLowerCase().includes(q) ||
          f.properties.title.toLowerCase().includes(q) ||
          f.properties.settlements.toLowerCase().includes(q) ||
          f.properties.modernSettlement.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [mapQuery, geoJson]);

  // Attach GeoJSON source and layers idempotently (called on initial load & after style switch)
  const attachParishLayers = React.useCallback((map: maplibregl.Map) => {
    if (map.getSource(SOURCE_ID)) return;

    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data: filteredGeoJsonRef.current,
      cluster: true,
      clusterMaxZoom: 11,
      clusterRadius: 42,
    });

    const isDark = document.documentElement.classList.contains('dark');
    const strokeColor = isDark ? '#141824' : '#ffffff';

    // Clustered circles
    map.addLayer({
      id: 'parish-clusters',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': [
          'step',
          ['get', 'point_count'],
          '#2b4c8c',
          12,
          '#4338ca',
          35,
          '#b45309',
        ],
        'circle-radius': ['step', ['get', 'point_count'], 17, 12, 22, 35, 27],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': strokeColor,
        'circle-opacity': 0.92,
      },
    });

    // Cluster count labels
    map.addLayer({
      id: 'parish-cluster-count',
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 12,
      },
      paint: {
        'text-color': '#ffffff',
      },
    });

    // Outer emerald ring for parishes with digitized online scans
    map.addLayer({
      id: 'parish-digitized-halo',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['all', ['!', ['has', 'point_count']], ['>', ['get', 'digitizedCount'], 0]],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 8, 12, 12],
        'circle-color': 'transparent',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#10b981',
        'circle-stroke-opacity': 0.75,
      },
    });

    // Unclustered parish points color-coded by confession
    map.addLayer({
      id: 'parish-points',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': [
          'match',
          ['get', 'religion'],
          'orthodox',
          RELIGIONS.orthodox.mapColor,
          'roman_catholic',
          RELIGIONS.roman_catholic.mapColor,
          'greek_catholic',
          RELIGIONS.greek_catholic.mapColor,
          'judaism',
          RELIGIONS.judaism.mapColor,
          'lutheran',
          RELIGIONS.lutheran.mapColor,
          RELIGIONS.orthodox.mapColor,
        ],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 5.5, 12, 8.5],
        'circle-stroke-width': 2,
        'circle-stroke-color': strokeColor,
      },
    });

    // Highlight ring for currently selected parish
    map.addLayer({
      id: 'parish-selected-ring',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'id'], selectedIdRef.current],
      paint: {
        'circle-radius': 15,
        'circle-color': 'transparent',
        'circle-stroke-width': 3,
        'circle-stroke-color': '#2b4c8c',
      },
    });
  }, []);

  const selectFeature = React.useCallback(
    (feature: EnrichedGeoJsonFeature | null, fly = true) => {
      setSelectedParish(feature);
      const map = mapRef.current;

      if (map && map.getLayer('parish-selected-ring')) {
        map.setFilter('parish-selected-ring', [
          '==',
          ['get', 'id'],
          feature?.properties.id ?? '',
        ]);
      }

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (feature) {
          url.searchParams.set('focus', feature.properties.id);
        } else {
          url.searchParams.delete('focus');
        }
        window.history.replaceState(null, '', url.pathname + url.search);
      }

      if (feature && map && fly) {
        map.flyTo({
          center: feature.geometry.coordinates,
          zoom: Math.max(map.getZoom(), 12),
          duration: 850,
          essential: true,
        });
      }
    },
    [],
  );

  // Load GeoJSON dataset
  React.useEffect(() => {
    const controller = new AbortController();
    fetch('/data/parafii.geojson', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: EnrichedGeoJson) => {
        setGeoJson(data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadError('Не вдалося завантажити геодані парафій.');
      });
    return () => controller.abort();
  }, []);

  // Initialize MapLibre GL JS v6 once
  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    if (!detectWebGLSupport()) {
      setWebglSupported(false);
      return;
    }

    maplibregl.setWorkerUrl(workerUrl);

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASEMAP_STYLES[getInitialBasemap()].url,
      center: RIVNE_CENTER,
      zoom: 7.4,
      maxZoom: 17,
      minZoom: 4,
      attributionControl: { compact: true },
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      'bottom-right',
    );
    map.addControl(
      new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: false },
        trackUserLocation: false,
      }),
      'bottom-right',
    );
    map.addControl(new maplibregl.FullscreenControl(), 'bottom-right');

    const hoverPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'text-xs font-medium',
    });
    hoverPopupRef.current = hoverPopup;

    map.on('style.load', () => {
      attachParishLayers(map);
      setMapReady(true);
    });

    // Cluster click → zoom in
    map.on('click', 'parish-clusters', async (e: maplibregl.MapLayerMouseEvent) => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: ['parish-clusters'],
      });
      const cluster = features[0];
      if (!cluster) return;
      const clusterId = cluster.properties?.cluster_id as number | undefined;
      const source = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (clusterId === undefined || !source) return;
      try {
        const zoom = await source.getClusterExpansionZoom(clusterId);
        const geom = cluster.geometry as { type: string; coordinates?: [number, number] };
        if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
          map.easeTo({ center: geom.coordinates, zoom: zoom + 0.5, duration: 500 });
        }
      } catch {
        // Ignore expansion errors if style changed mid-click
      }
    });

    // Unclustered parish click → open safe React card
    map.on('click', 'parish-points', (e: maplibregl.MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const id = String(feature.properties?.id ?? '');
      const fullFeature = filteredGeoJsonRef.current.features.find(
        (f) => f.properties.id === id,
      );
      if (fullFeature) {
        selectFeature(fullFeature, true);
      }
    });

    // Hover feedback (textContent-safe via Popup.setText)
    map.on('mouseenter', 'parish-points', (e: maplibregl.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features?.[0];
      if (!f) return;
      const geom = f.geometry as { type: string; coordinates?: [number, number] };
      if (geom.type !== 'Point' || !Array.isArray(geom.coordinates)) return;
      const title = String(f.properties?.title ?? '');
      hoverPopup.setLngLat(geom.coordinates).setText(title).addTo(map);
    });
    map.on('mouseleave', 'parish-points', () => {
      map.getCanvas().style.cursor = '';
      hoverPopup.remove();
    });
    map.on('mouseenter', 'parish-clusters', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'parish-clusters', () => {
      map.getCanvas().style.cursor = '';
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      hoverPopup.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [attachParishLayers, selectFeature]);

  // Listen to global site theme changes to sync basemap automatically
  React.useEffect(() => {
    const onThemeChange = (e: Event) => {
      if (userPickedBasemapRef.current) return;
      const theme = (e as CustomEvent<{ theme: 'light' | 'dark' }>).detail?.theme;
      const nextStyle: BasemapStyleId = theme === 'dark' ? 'dark' : 'liberty';
      setBasemap(nextStyle);
      if (mapRef.current) {
        mapRef.current.setStyle(BASEMAP_STYLES[nextStyle].url);
      }
    };
    window.addEventListener('daro:theme-change', onThemeChange);
    return () => window.removeEventListener('daro:theme-change', onThemeChange);
  }, []);

  // Push filtered GeoJSON into MapLibre source + handle initial ?focus=<id> or fitBounds
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !geoJson) return;

    const source = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(filteredGeoJson);
    }

    if (!initialFocusHandledRef.current && geoJson.features.length > 0) {
      initialFocusHandledRef.current = true;
      const focusId = new URLSearchParams(window.location.search).get('focus');
      if (focusId) {
        const target = geoJson.features.find((f) => f.properties.id === focusId);
        if (target) {
          selectFeature(target, true);
          return;
        }
      }
      const bounds = computeBounds(geoJson.features);
      if (bounds) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 9.5, duration: 0 });
      }
    }
  }, [filteredGeoJson, geoJson, mapReady, selectFeature]);

  const handleBasemapChange = (next: BasemapStyleId) => {
    userPickedBasemapRef.current = true;
    setBasemap(next);
    if (mapRef.current) {
      mapRef.current.setStyle(BASEMAP_STYLES[next].url);
    }
  };

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = computeBounds(filteredFeatures.length > 0 ? filteredFeatures : (geoJson?.features ?? []));
    if (bounds) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 10, duration: 700 });
    }
  };

  const handleCopyShareLink = async () => {
    if (!selectedParish) return;
    const shareUrl = `${window.location.origin}/?focus=${encodeURIComponent(selectedParish.properties.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures in insecure contexts
    }
  };

  const activeFilterCount = selectedReligions.length + (onlyDigitized ? 1 : 0);

  if (!webglSupported) {
    return (
      <div className={cn('flex h-full flex-col items-center justify-center gap-4 bg-muted/40 p-8 text-center', className)}>
        <div className="flex size-12 items-center justify-center rounded-xl border bg-card">
          <MapPin className="size-6 text-primary" />
        </div>
        <div className="max-w-md flex flex-col gap-1.5">
          <h2 className="font-serif text-lg font-semibold">
            Ваш браузер не підтримує WebGL для векторної карти
          </h2>
          <p className="text-sm text-muted-foreground">
            Ви можете переглядати всі парафії каталогу ДАРО в ієрархічному списку або через пошук.
          </p>
        </div>
        <div className="flex gap-2">
          <Button render={<a href="/hierarchy/" />} nativeButton={false}>
            Список парафій
          </Button>
          <Button variant="outline" render={<a href="/search/" />} nativeButton={false}>
            Пошук
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('relative h-full w-full overflow-hidden bg-muted/30', className)}>
      {/* MapLibre WebGL Canvas Container */}
      <div
        ref={containerRef}
        className="h-full w-full"
        role="region"
        aria-label="Інтерактивна мапа парафій ДАРО"
      />

      {/* Initial Loading Overlay */}
      {!mapReady && !loadError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-4 shadow-sm">
            <MapPin className="size-6 animate-pulse text-primary" />
            <p className="text-sm font-medium text-muted-foreground">
              Завантаження векторної карти парафій…
            </p>
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 p-4">
          <Card className="max-w-sm text-center">
            <CardHeader>
              <CardTitle className="font-serif text-base">{loadError}</CardTitle>
            </CardHeader>
            <CardFooter className="justify-center">
              <Button size="sm" onClick={() => window.location.reload()}>
                Спробувати ще раз
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}

      {/* Top-Left Floating Search & Filters Bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-14 z-10 flex flex-col items-start gap-2 sm:right-auto sm:max-w-md">
        <div className="pointer-events-auto flex w-full items-center gap-1.5">
          {/* Inline Map Quick Search */}
          <div className="relative flex-1">
            <InputGroup className="h-9 bg-card/95 shadow-md backdrop-blur-md">
              <InputGroupAddon align="inline-start">
                <Search className="size-4" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={mapQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setMapQuery(e.target.value)}
                placeholder="Пошук села або парафії…"
                aria-label="Пошук парафії на мапі"
              />
              {mapQuery && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setMapQuery('')}
                    aria-label="Очистити пошук по мапі"
                  >
                    <X className="size-3.5" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            {/* Quick Search Suggestions Dropdown */}
            {searchFocused && quickMatches.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
                {quickMatches.map((feature) => (
                  <button
                    key={feature.properties.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setMapQuery('');
                      setSearchFocused(false);
                      selectFeature(feature, true);
                    }}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted"
                  >
                    <ReligionIcon
                      religion={feature.properties.religion}
                      className="mt-0.5 size-3.5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-foreground">
                        {feature.properties.title}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {feature.properties.modernSettlement ||
                          feature.properties.churchSettlement}
                      </div>
                    </div>
                    {feature.properties.digitizedCount > 0 && (
                      <Badge
                        variant="secondary"
                        className="shrink-0 bg-scan-surface text-scan-surface-fg text-[10px]"
                      >
                        {feature.properties.digitizedCount}
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Filter Drawer Toggle */}
          <Button
            variant={filtersOpen || activeFilterCount > 0 ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFiltersOpen((v) => !v)}
            className="h-9 shrink-0 gap-1.5 bg-card/95 text-foreground shadow-md backdrop-blur-md data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
            data-active={filtersOpen || activeFilterCount > 0}
            aria-expanded={filtersOpen}
            aria-label="Фільтри мапи"
          >
            <Filter className="size-3.5" />
            <span className="hidden sm:inline">Фільтри</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-background/20 font-mono text-[10px]">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        {/* Expandable Filter Popover Card */}
        {filtersOpen && (
          <Card className="pointer-events-auto w-full gap-3 bg-card/95 p-3.5 shadow-lg backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Конфесії ({filteredFeatures.length} із {geoJson?.features.length ?? 0})
              </span>
              {activeFilterCount > 0 && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setSelectedReligions([]);
                    setOnlyDigitized(false);
                  }}
                >
                  Скинути
                </Button>
              )}
            </div>

            <ToggleGroup
              multiple
              value={selectedReligions}
              onValueChange={(vals) => setSelectedReligions(vals as ReligionKey[])}
              variant="outline"
              size="sm"
              className="flex flex-wrap gap-1"
              aria-label="Фільтр парафій на мапі за конфесією"
            >
              {RELIGION_ORDER.map((key) => (
                <ToggleGroupItem
                  key={key}
                  value={key}
                  className="h-7 gap-1.5 rounded-full px-2.5 text-[11px]"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: RELIGIONS[key].mapColor }}
                  />
                  <span>{RELIGIONS[key].shortLabel}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            <label className="flex cursor-pointer items-center justify-between gap-2 border-t pt-2.5 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5">
                <FileCheck2 className="size-3.5 text-scan" />
                <span>Лише з онлайн-сканами ДАРО</span>
              </span>
              <Switch
                checked={onlyDigitized}
                onCheckedChange={setOnlyDigitized}
                size="sm"
              />
            </label>
          </Card>
        )}
      </div>

      {/* Top-Right Basemap Style & Reset View Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon-sm"
                className="size-9 bg-card/95 shadow-md backdrop-blur-md"
                aria-label="Обрати стиль карти"
              />
            }
          >
            <Layers className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Підкладка карти (OpenFreeMap)</DropdownMenuLabel>
              {(Object.keys(BASEMAP_STYLES) as BasemapStyleId[]).map((id) => (
                <DropdownMenuItem
                  key={id}
                  onClick={() => handleBasemapChange(id)}
                >
                  <span className="flex-1">{BASEMAP_STYLES[id].label}</span>
                  {basemap === id && <Check className="size-3.5 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={handleResetView}
          className="size-9 bg-card/95 shadow-md backdrop-blur-md"
          title="Показати всі парафії"
          aria-label="Скинути масштаб до всіх парафій"
        >
          <LocateFixed className="size-4" />
        </Button>
      </div>

      {/* Selected Parish Detail Card Overlay (Safe React UI — zero innerHTML) */}
      {selectedParish && (
        <div className="absolute bottom-3 left-3 right-3 z-10 sm:right-auto sm:w-96">
          <Card className="gap-3 bg-card/96 shadow-xl backdrop-blur-md">
            <CardHeader className="gap-2 pb-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/60">
                    <ReligionIcon
                      religion={selectedParish.properties.religion}
                      className="size-4"
                    />
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-xs font-medium',
                      getReligionMeta(selectedParish.properties.religion).badgeClass,
                    )}
                  >
                    {getReligionMeta(selectedParish.properties.religion).label}
                  </Badge>
                </div>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => selectFeature(null, false)}
                  aria-label="Закрити картку парафії"
                >
                  <X className="size-4" />
                </Button>
              </div>
              <CardTitle className="font-serif text-base leading-snug">
                {selectedParish.properties.title}
              </CardTitle>
            </CardHeader>

            <CardContent className="flex flex-col gap-2 text-xs text-muted-foreground">
              {selectedParish.properties.modernSettlement && (
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span className="text-foreground/90">
                    {selectedParish.properties.modernSettlement}
                  </span>
                </div>
              )}
              {selectedParish.properties.settlements && (
                <p className="line-clamp-3 leading-relaxed">
                  {selectedParish.properties.settlements}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Badge variant="secondary" className="gap-1 font-mono text-[11px]">
                  <BookOpen className="size-3" />
                  {selectedParish.properties.booksCount} кн.
                </Badge>
                {selectedParish.properties.digitizedCount > 0 ? (
                  <Badge
                    variant="outline"
                    className="gap-1 border-scan/30 bg-scan-surface font-mono text-[11px] text-scan-surface-fg"
                  >
                    <FileCheck2 className="size-3" />
                    {selectedParish.properties.digitizedCount} оцифровано в ДАРО
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[11px] text-muted-foreground">
                    Сканів на сайті ДАРО ще немає
                  </Badge>
                )}
              </div>
            </CardContent>

            <CardFooter className="justify-between gap-2 border-t pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyShareLink}
                className="gap-1.5"
              >
                {copiedLink ? (
                  <>
                    <Check className="size-3.5 text-scan" />
                    <span>Скопійовано</span>
                  </>
                ) : (
                  <>
                    <Link2 className="size-3.5" />
                    <span>Посилання</span>
                  </>
                )}
              </Button>
              <Button
                size="sm"
                render={<a href={getParishUrl(selectedParish.properties.id)} />}
                nativeButton={false}
                className="gap-1.5"
              >
                <span>Метричні книги</span>
                <ArrowRight className="size-3.5" />
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}

      {/* Subtle Counter Pill when no parish is selected */}
      {!selectedParish && mapReady && geoJson && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden sm:flex items-center gap-2 rounded-full border bg-card/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-md">
          <Maximize2 className="size-3 text-primary" />
          <span>
            Показано <strong className="font-mono text-foreground">{filteredFeatures.length}</strong>{' '}
            парафій · зелена обводка — є онлайн-скани
          </span>
        </div>
      )}
    </div>
  );
}
