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
    label: 'Світла (Positron)',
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

/**
 * Registers the user's custom 2x Retina confession marker PNGs (62x92 -> 31x46 CSS px)
 * into the active MapLibre style image sprite. Re-invoked safely on style changes.
 */
async function ensureMarkerImages(
  map: maplibregl.Map,
  cache: Map<string, ImageBitmap | HTMLImageElement>,
): Promise<boolean> {
  const entries = RELIGION_ORDER.map((key) => RELIGIONS[key]);
  let allLoaded = true;

  await Promise.all(
    entries.map(async (meta) => {
      if (map.hasImage(meta.mapImageId)) return;

      let img = cache.get(meta.mapImageId);
      if (!img) {
        try {
          const response = await map.loadImage(meta.markerIcon);
          img = response.data;
          cache.set(meta.mapImageId, img);
        } catch {
          allLoaded = false;
          return;
        }
      }

      if (img && !map.hasImage(meta.mapImageId)) {
        map.addImage(meta.mapImageId, img, { pixelRatio: 2 });
      }
    }),
  );

  return allLoaded;
}

interface ParishMapExplorerProps {
  className?: string;
}

export default function ParishMapExplorer({ className }: ParishMapExplorerProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<maplibregl.Map | null>(null);
  const hoverPopupRef = React.useRef<maplibregl.Popup | null>(null);
  const imageCacheRef = React.useRef<Map<string, ImageBitmap | HTMLImageElement>>(new Map());
  const styleGenerationRef = React.useRef(0);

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

  // Attach GeoJSON source, custom confession marker pins, and cluster layers idempotently
  const attachParishLayers = React.useCallback(async (map: maplibregl.Map, generation: number) => {
    const iconsLoaded = await ensureMarkerImages(map, imageCacheRef.current);

    // Abort if map was unmounted or another style load superseded this one
    if (mapRef.current !== map || styleGenerationRef.current !== generation) return;
    if (map.getSource(SOURCE_ID)) return;

    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data: filteredGeoJsonRef.current,
      cluster: true,
      clusterMaxZoom: 11,
      clusterRadius: 44,
    });

    const isDark = document.documentElement.classList.contains('dark');
    const strokeColor = isDark ? '#141721' : '#ffffff';

    // Selected parish subtle ground halo underneath the custom pin tip
    map.addLayer({
      id: 'parish-selected-ring',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'id'], selectedIdRef.current],
      paint: {
        'circle-radius': 18,
        'circle-color': isDark ? 'rgba(132, 115, 255, 0.22)' : 'rgba(90, 52, 221, 0.16)',
        'circle-stroke-width': 2.5,
        'circle-stroke-color': isDark ? '#8473ff' : '#5A34DD',
      },
    });

    // Unclustered parish markers using the user's custom religion pin icons
    if (iconsLoaded) {
      map.addLayer({
        id: 'parish-points',
        type: 'symbol',
        source: SOURCE_ID,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': [
            'match',
            ['get', 'religion'],
            'orthodox',
            RELIGIONS.orthodox.mapImageId,
            'roman_catholic',
            RELIGIONS.roman_catholic.mapImageId,
            'greek_catholic',
            RELIGIONS.greek_catholic.mapImageId,
            'judaism',
            RELIGIONS.judaism.mapImageId,
            'lutheran',
            RELIGIONS.lutheran.mapImageId,
            RELIGIONS.orthodox.mapImageId,
          ],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.72, 10, 0.9, 13, 1.04],
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['*', -1, ['coalesce', ['get', 'digitizedCount'], 0]],
        },
      });
    } else {
      // Fallback circle markers only if PNG icons failed to load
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
    }

    // Clustered circles in cohesive brand-indigo ramp (#6b5ce7 -> #5A34DD -> #3b22b0)
    map.addLayer({
      id: 'parish-clusters',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': [
          'step',
          ['get', 'point_count'],
          '#6d5ae6',
          12,
          '#5A34DD',
          40,
          '#3e22b5',
        ],
        'circle-radius': ['step', ['get', 'point_count'], 17, 12, 22, 40, 27],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': strokeColor,
        'circle-opacity': 0.94,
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

    setMapReady(true);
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
          duration: 750,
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
        setLoadError('Не вдалося завантажити геодані парафій');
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
      offset: [0, -34],
      className: 'daro-map-tooltip',
    });
    hoverPopupRef.current = hoverPopup;

    map.on('style.load', () => {
      styleGenerationRef.current += 1;
      void attachParishLayers(map, styleGenerationRef.current);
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
          map.easeTo({ center: geom.coordinates, zoom: zoom + 0.5, duration: 480 });
        }
      } catch {
        // Ignore expansion errors if style changed mid-click
      }
    });

    // Unclustered parish pin click → open safe React card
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
    const bounds = computeBounds(
      filteredFeatures.length > 0 ? filteredFeatures : (geoJson?.features ?? []),
    );
    if (bounds) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 10, duration: 650 });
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
          <MapPin className="size-5 text-primary" strokeWidth={1.75} />
        </div>
        <div className="max-w-md flex flex-col gap-1.5">
          <h2 className="font-heading text-lg font-medium">
            Браузер не підтримує WebGL для векторної карти
          </h2>
          <p className="text-sm text-muted-foreground">
            Переглядайте всі парафії каталогу ДАРО в ієрархічному списку або через пошук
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

      {/* Initial Loading Overlay (calm, no pulsing motion) */}
      {!mapReady && !loadError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/75 backdrop-blur-xs">
          <div className="surface-floating flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <img src="/logo.svg" alt="" width={24} height={24} className="size-6 rounded-md" />
            <p className="text-sm font-medium text-muted-foreground">
              Завантаження мапи парафій…
            </p>
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 p-4">
          <Card className="max-w-sm text-center">
            <CardHeader>
              <CardTitle className="font-heading text-base font-medium">{loadError}</CardTitle>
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
      <div className="pointer-events-none absolute top-3 left-3 right-14 z-10 flex flex-col items-start gap-2 sm:right-auto sm:w-[348px]">
        <div className="pointer-events-auto flex w-full items-center gap-2">
          {/* Inline Map Quick Search */}
          <div className="relative flex-1">
            <InputGroup className="surface-floating h-9 rounded-lg bg-card/95 backdrop-blur-md">
              <InputGroupAddon align="inline-start">
                <Search className="size-4 text-muted-foreground" strokeWidth={1.75} />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={mapQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setMapQuery(e.target.value)}
                placeholder="Пошук села або парафії"
                aria-label="Пошук парафії на мапі"
              />
              {mapQuery && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setMapQuery('')}
                    aria-label="Очистити пошук по мапі"
                  >
                    <X className="size-3.5" strokeWidth={1.75} />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            {/* Quick Search Suggestions Dropdown */}
            {searchFocused && quickMatches.length > 0 && (
              <div className="surface-floating absolute top-full left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground">
                {quickMatches.map((feature) => {
                  const meta = getReligionMeta(feature.properties.religion);
                  return (
                    <button
                      key={feature.properties.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setMapQuery('');
                        setSearchFocused(false);
                        selectFeature(feature, true);
                      }}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-150 hover:bg-secondary"
                    >
                      <span className="mt-0.5 flex w-4 shrink-0 justify-center">
                        <img
                          src={meta.markerIcon}
                          alt=""
                          width={12}
                          height={18}
                          className="h-4.5 w-auto object-contain"
                        />
                      </span>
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
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-scan-surface-fg">
                          {feature.properties.digitizedCount} PDF
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Filter Drawer Toggle */}
          <Button
            variant={filtersOpen || activeFilterCount > 0 ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFiltersOpen((v) => !v)}
            className="surface-floating h-9 shrink-0 gap-1.5 rounded-lg bg-card/95 text-foreground backdrop-blur-md data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
            data-active={filtersOpen || activeFilterCount > 0}
            aria-expanded={filtersOpen}
            aria-label="Фільтри мапи"
          >
            <Filter className="size-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Фільтри</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex size-4 items-center justify-center rounded bg-background/20 font-mono text-[11px] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        {/* Expandable Filter Popover Card */}
        {filtersOpen && (
          <Card className="surface-floating pointer-events-auto w-full gap-3 rounded-xl bg-card/96 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground tabular-nums">
                Конфесії · {filteredFeatures.length} із {geoJson?.features.length ?? 0}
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
              className="flex flex-wrap gap-1.5"
              aria-label="Фільтр парафій на мапі за конфесією"
            >
              {RELIGION_ORDER.map((key) => {
                const meta = RELIGIONS[key];
                return (
                  <ToggleGroupItem
                    key={key}
                    value={key}
                    className="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
                  >
                    <img
                      src={meta.markerIcon}
                      alt=""
                      width={11}
                      height={16}
                      className="h-4 w-auto shrink-0 object-contain"
                    />
                    <span>{meta.shortLabel}</span>
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>

            <label className="flex cursor-pointer items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-foreground">
              <span className="inline-flex items-center gap-2">
                <FileCheck2 className="size-4 text-scan" strokeWidth={1.75} />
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
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon-sm"
                className="surface-floating size-9 rounded-lg bg-card/95 backdrop-blur-md"
                aria-label="Обрати стиль карти"
              />
            }
          >
            <Layers className="size-4" strokeWidth={1.75} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Підкладка карти</DropdownMenuLabel>
              {(Object.keys(BASEMAP_STYLES) as BasemapStyleId[]).map((id) => (
                <DropdownMenuItem
                  key={id}
                  onClick={() => handleBasemapChange(id)}
                >
                  <span className="flex-1">{BASEMAP_STYLES[id].label}</span>
                  {basemap === id && <Check className="size-4 text-primary" strokeWidth={1.75} />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={handleResetView}
          className="surface-floating size-9 rounded-lg bg-card/95 backdrop-blur-md"
          title="Показати всі парафії"
          aria-label="Скинути масштаб до всіх парафій"
        >
          <LocateFixed className="size-4" strokeWidth={1.75} />
        </Button>
      </div>

      {/* Selected Parish Detail Card Overlay (Safe React UI — zero innerHTML) */}
      {selectedParish && (
        <div className="absolute bottom-3 left-3 right-3 z-10 sm:right-auto sm:w-[368px]">
          <Card className="surface-floating gap-3 rounded-xl bg-card/96 backdrop-blur-md">
            <CardHeader className="gap-2 pb-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src={getReligionMeta(selectedParish.properties.religion).markerIcon}
                    alt=""
                    width={16}
                    height={24}
                    className="h-6 w-auto shrink-0 object-contain"
                  />
                  <Badge
                    variant="outline"
                    className={cn(
                      'rounded-md text-xs font-medium',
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
                  <X className="size-4" strokeWidth={1.75} />
                </Button>
              </div>
              <CardTitle className="font-heading text-base font-semibold leading-snug">
                {selectedParish.properties.title}
              </CardTitle>
            </CardHeader>

            <CardContent className="flex flex-col gap-2 text-xs text-muted-foreground">
              {selectedParish.properties.modernSettlement && (
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={1.75} />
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
              <div className="flex flex-wrap items-center gap-2 pt-1 tabular-nums">
                <span className="inline-flex items-center gap-1.5 rounded-md border bg-secondary/70 px-2 py-0.5 font-mono text-xs text-foreground">
                  <BookOpen className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
                  {selectedParish.properties.booksCount} кн.
                </span>
                {selectedParish.properties.digitizedCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-scan/25 bg-scan-surface px-2 py-0.5 font-mono text-xs font-medium text-scan-surface-fg">
                    <FileCheck2 className="size-3.5" strokeWidth={1.75} />
                    {selectedParish.properties.digitizedCount} PDF у ДАРО
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Онлайн-сканів ще немає
                  </span>
                )}
              </div>
            </CardContent>

            <CardFooter className="justify-between gap-2 border-t pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyShareLink}
                className="gap-1.5 rounded-lg"
              >
                {copiedLink ? (
                  <>
                    <Check className="size-3.5 text-scan" strokeWidth={1.75} />
                    <span>Скопійовано</span>
                  </>
                ) : (
                  <>
                    <Link2 className="size-3.5" strokeWidth={1.75} />
                    <span>Посилання</span>
                  </>
                )}
              </Button>
              <Button
                size="sm"
                className="gap-1.5 rounded-lg"
                render={<a href={getParishUrl(selectedParish.properties.id)} />}
                nativeButton={false}
              >
                <span>Відкрити досьє</span>
                <ArrowRight className="size-3.5" strokeWidth={1.75} />
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </div>
  );
}
