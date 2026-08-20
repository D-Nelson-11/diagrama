import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FlowDiagram from './FlowDiagram';
import DetailPanel from './DetailPanel';
import { SECTIONS } from '../data/roadmapData';
import { SHEETS_API, TOBE_SHEET_ID } from '../lib/api';

// Las tabs se descubren solas: el backend lista las pestañas de los spreadsheets
// permitidos que empiezan con 'Flujo' (GET {SHEETS_API}/tabs) y cada una se vuelve
// una tab de la app. Agregar una pestaña al sheet = tab nueva, sin tocar código.
//
// Personalización opcional por nombre de pestaña (trim aplicado). Defaults:
// label = nombre de la pestaña, base = [], allSnake = true.
const TAB_OVERRIDES = {
  'Flujo de proceso': {
    label: 'Flujo de Torre Marítimo',
    base: SECTIONS,        // incluye las secciones estáticas Entradas/Configuracion
    allSnake: false,       // layout legacy: torre1 snake + columnas verticales
  },
};

// 'Flujo de proceso Terestre' → 'flujo_de_proceso_terestre' (key estable por tab)
const slugify = (s) =>
  s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

function buildTab({ id, tab }) {
  const o = TAB_OVERRIDES[tab.trim()] || {};
  return {
    key:      slugify(tab),
    label:    o.label ?? tab.trim(),
    base:     o.base ?? [],
    allSnake: o.allSnake ?? true,
    sheetId:  id,
    sheetTab: tab,
  };
}

const AUTO_COLORS = ['blue', 'teal', 'amber', 'purple'];

function mergeSheetData(base, data, allSnake = false) {
  // Formato nuevo: { sections: [{ id, label, items }] }. Formato viejo (workapp): { id: items }
  const sheetSections = Array.isArray(data.sections)
    ? data.sections
    : Object.entries(data).map(([id, items]) => ({ id, label: id, items }));

  const byId = new Map(sheetSections.map(s => [s.id, s]));

  // Secciones definidas en código: conservan metadata y posición, toman items del sheet
  const merged = base.map(sec =>
    byId.has(sec.id) ? { ...sec, items: byId.get(sec.id).items } : sec
  );

  // Secciones nuevas del sheet → se crean automáticamente en el orden del sheet.
  // Si no hay sección serpiente todavía, la primera nueva es el ancla.
  const known = new Set(base.map(s => s.id));
  let hasSnake = merged.some(s => s.layout === 'snake' || s.id === 'torre1');
  for (const s of sheetSections) {
    if (known.has(s.id)) continue;
    merged.push({
      id: s.id,
      label: s.label,
      subtitle: '',
      phase: merged.length + 1,
      color: AUTO_COLORS[merged.length % AUTO_COLORS.length],
      ...(allSnake || !hasSnake ? { layout: 'snake' } : {}),
      items: s.items,
    });
    hasSnake = true;
  }
  return merged;
}

// Vistas reducidas: misma pantalla, pero la barra de tabs solo muestra las que hacen
// match. Sirven para dejar una pantalla dedicada abierta en otro monitor (#/unificados).
// Las tabs siguen apareciendo también en la vista completa (#/as-is).
const VIEWS = {
  unificados: {
    label: 'Unificados',
    // match por key (slug sin acentos): 'flujo_unificado_maritimo' / '..._terrestre'
    match: (t) => /unificado/.test(t.key) && /(maritimo|terrestre)/.test(t.key),
  },
};

// Cada pantalla ve solo su spreadsheet: el TO BE vive en un archivo aparte.
const inScope = (t, scope) =>
  scope === 'to-be' ? t.sheetId === TOBE_SHEET_ID : t.sheetId !== TOBE_SHEET_ID;

const filterTabs = (list, view, scope) =>
  list.filter(t => inScope(t, scope) && (!view || !VIEWS[view] || VIEWS[view].match(t)));

// Pantalla de flujos: barra de tabs + diagrama + panel lateral.
// `scope` decide de qué spreadsheet salen las tabs ('as-is' | 'to-be');
// `view` es una vista reducida dentro del scope (null = todas las tabs).
function FlowsPage({ apiKey, onInvalidKey, view = null, scope = 'as-is' }) {
  const navigate = useNavigate();
  const esToBe = scope === 'to-be';
  const [selected, setSelected]   = useState(null);
  const [tabs, setTabs]           = useState([]);
  const [activeTab, setActiveTab] = useState(null);
  const [sectionsByTab, setSectionsByTab] = useState({});
  const [syncing, setSyncing]     = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [panelView, setPanelView] = useState('resumen');  // tab del panel lateral
  const [panelAbierto, setPanelAbierto] = useState(true);
  const [sistemaFilter, setSistemaFilter] = useState(null);  // atenúa actividades de otros sistemas
  const [responsableFilter, setResponsableFilter] = useState(null);  // atenúa actividades de otros responsables
  const loadedTabs = useRef(new Set());

  // Al seleccionar una tarjeta, el panel brinca a Detalle (se puede regresar a
  // Resumen). Si estaba colapsado se abre: si no, el clic no haría nada visible.
  const onSelect = useCallback((item) => {
    setSelected(item);
    setPanelView('detalle');
    setPanelAbierto(true);
  }, []);

  const handleSync = useCallback(async (tabDef) => {
    setSyncing(true);
    setSyncError(null);
    try {
      const sep   = SHEETS_API.includes('?') ? '&' : '?';
      const query = `id=${encodeURIComponent(tabDef.sheetId)}&tab=${encodeURIComponent(tabDef.sheetTab)}`;
      const res = await fetch(`${SHEETS_API}${sep}${query}`, { headers: { 'x-api-key': apiKey } });
      if (res.status === 401) { onInvalidKey(); return; }
      if (!res.ok) throw new Error(`Error ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setSectionsByTab(prev => ({ ...prev, [tabDef.key]: mergeSheetData(tabDef.base, data, tabDef.allSnake) }));
      loadedTabs.current.add(tabDef.key);
    } catch (e) {
      setSyncError(e.message);
    } finally {
      setSyncing(false);
    }
  }, [apiKey, onInvalidKey]);

  // Descubrir las tabs desde el backend y cargar la primera
  const loadTabs = useCallback(async () => {
    try {
      const res = await fetch(`${SHEETS_API}/tabs`, { headers: { 'x-api-key': apiKey } });
      if (res.status === 401) { onInvalidKey(); return; }
      if (!res.ok) throw new Error(`Error ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const built = (data.tabs || []).map(buildTab);
      setSyncError(null);
      setTabs(built);
      setSectionsByTab(Object.fromEntries(built.map(t => [t.key, t.base])));
      // Arranca en la primera tab VISIBLE según la ruta (vista reducida o completa)
      const first = filterTabs(built, view, scope)[0];
      if (first) {
        setActiveTab(first.key);
        handleSync(first);
      }
    } catch (e) {
      setSyncError(e.message);
    }
  }, [handleSync, apiKey, onInvalidKey, view, scope]);

  const switchTab = useCallback((tabDef) => {
    if (tabDef.key === activeTab) return;
    setActiveTab(tabDef.key);
    setSelected(null);
    setPanelView('resumen');
    setSistemaFilter(null);
    setResponsableFilter(null);
    setSyncError(null);
    if (!loadedTabs.current.has(tabDef.key)) handleSync(tabDef);
  }, [activeTab, handleSync]);

  // Descubrimiento inicial de tabs (fetch legítimo en mount; la regla marca el setState síncrono interno)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadTabs(); }, [loadTabs]);

  // Tabs que se muestran: todas, o solo las de la vista reducida (#/unificados)
  const visibleTabs = useMemo(() => filterTabs(tabs, view, scope), [tabs, view, scope]);

  // Si la tab activa quedó fuera de la vista, brinca a la primera visible.
  // El setState va detrás de un guard, no cicla.
  useEffect(() => {
    if (!visibleTabs.length) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!visibleTabs.some(t => t.key === activeTab)) switchTab(visibleTabs[0]);
  }, [visibleTabs, activeTab, switchTab]);

  const activeDef = tabs.find(t => t.key === activeTab);
  // No se dibuja una tab que quedó fuera del scope o de la vista (evita el
  // parpadeo mientras el efecto reconcilia)
  const showDiagram = visibleTabs.some(t => t.key === activeTab);

  return (
    <>
      <header>
        <Link to="/" className="logo">VESTA</Link>
        <div className="flow-tabs">
          {visibleTabs.map(t => (
            <button
              key={t.key}
              className={`flow-tab${t.key === activeTab ? ' active' : ''}`}
              onClick={() => switchTab(t)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="header-right">
          <button
            className="sync-btn"
            onClick={() => navigate('/')}
            title="Volver al inicio (AS IS / TO BE)"
          >
            ⌂ Inicio
          </button>
          {!esToBe && (
            <button
              className="sync-btn"
              onClick={() => navigate(view ? '/as-is' : '/unificados')}
              title={view ? 'Ver todos los flujos' : 'Pantalla solo con los flujos unificados (#/unificados)'}
            >
              {view ? '⤺ Ver todos' : '⧉ Solo unificados'}
            </button>
          )}
          {/* <button
            className="sync-btn"
            onClick={() => navigate('/tiempo')}
            title="Línea de tiempo del proceso"
          >
            ◷ Línea de tiempo
          </button> */}
          <span className="header-tag">
            {esToBe ? 'TO BE · Flujos propuestos' : 'AS IS · Flujo operativo · Importaciones'}
          </span>
          <button
            className="sync-btn"
            onClick={() => (activeDef ? handleSync(activeDef) : loadTabs())}
            disabled={syncing}
            title={syncError ? `Error: ${syncError}` : 'Sincronizar con Google Sheets'}
          >
            {syncing ? 'Sincronizando…' : syncError ? '⚠ Reintentar' : '↻ Sincronizar'}
          </button>
        </div>
      </header>
      <div className="diagram-page">
        <div className="flow-canvas">
          {!visibleTabs.length && tabs.length > 0 && (
            <div style={{ padding: 32, color: '#8b92a5', fontSize: 13 }}>
              {view
                ? `No hay flujos que coincidan con la vista «${VIEWS[view].label}».`
                : esToBe
                ? 'Todavía no hay flujos propuestos publicados.'
                : 'No hay flujos disponibles.'}
            </div>
          )}
          {activeDef && showDiagram && (
            <FlowDiagram
              key={activeTab}
              tab={activeTab}
              onSelect={onSelect}
              selectedId={selected?.id}
              sections={sectionsByTab[activeTab] ?? activeDef.base}
              sistemaFilter={sistemaFilter}
              responsableFilter={responsableFilter}
            />
          )}
        </div>
        <div className={`side-panel${panelAbierto ? '' : ' collapsed'}`}>
          <button
            className="panel-toggle"
            onClick={() => setPanelAbierto(a => !a)}
            title={panelAbierto ? 'Ocultar el panel' : 'Mostrar el panel'}
          >
            {panelAbierto ? '›' : '‹'}
          </button>
          {panelAbierto && (
            <div className="side-panel-body">
              <DetailPanel
                selected={selected}
                sections={activeDef && showDiagram ? (sectionsByTab[activeTab] ?? activeDef.base) : []}
                view={panelView}
                onViewChange={setPanelView}
                sistemaFilter={sistemaFilter}
                onSistemaFilter={setSistemaFilter}
                responsableFilter={responsableFilter}
                onResponsableFilter={setResponsableFilter}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default FlowsPage;
