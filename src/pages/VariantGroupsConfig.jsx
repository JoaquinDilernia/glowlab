import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Layers, ChevronDown } from 'lucide-react';
import { apiRequest } from '../config';
import { useToast } from '../context/ToastContext';
import './StyleConfig.css';
import './VariantGroupsConfig.css';

// Piloto: solo estas dos tiendas ven el modulo (ver Sidebar.jsx STORE_EXCLUSIVE_ITEMS).
// TODO: quitar este guard cuando se libere a todas las tiendas.
const ALLOWED_STORE_IDS = ['2547699', '5320806', '6854698'];

// Seccion plegable. Cerrada por defecto para que la pagina no sea un scroll
// infinito; `actions` queda siempre visible a la derecha del titulo. Con
// `open`/`onToggle` se controla desde afuera (ej. abrir al escanear).
function Collapsible({ title, meta, actions, sub = false, hidden = false, defaultOpen = false, open, onToggle, children }) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const isOpen = open ?? innerOpen;
  if (hidden) return null;
  const toggle = () => (onToggle ? onToggle(!isOpen) : setInnerOpen(!isOpen));
  return (
    <div className={sub ? 'vg-collapse-sub' : 'config-section'}>
      <div className={`vg-collapse-head ${sub ? '' : 'section-header'}`}>
        <button type="button" className="vg-collapse-title" aria-expanded={isOpen} onClick={toggle}>
          <ChevronDown size={sub ? 16 : 18} className={`vg-chevron ${isOpen ? 'is-open' : ''}`} />
          {sub ? <strong>{title}</strong> : <h2>{title}</h2>}
          {meta && <span className="vg-collapse-meta">{meta}</span>}
        </button>
        {actions}
      </div>
      {isOpen && <div className="vg-collapse-body">{children}</div>}
    </div>
  );
}

// El circulo mide 44px como maximo: se recorta al centro en cuadrado y se
// guarda a 160px (alcanza para pantallas retina y pesa pocos KB por swatch).
const SWATCH_PHOTO_PX = 160;

function prepareSwatchPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return reject(new Error('Subí una foto JPG, PNG o WebP.'));
    }
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SWATCH_PHOTO_PX;
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SWATCH_PHOTO_PX, SWATCH_PHOTO_PX);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => reject(new Error('No pudimos leer la foto.'));
    img.src = URL.createObjectURL(file);
  });
}

const DEFAULT_CONFIG = {
  enabled: false,
  showOnListing: true,
  showOnPDP: true,
  swatchSize: 'md',
  swatchMode: 'image',
  colorSkuPrefixes: [],
  hideUnpublished: true,
  colorPalette: {},
  groups: [],
  ungrouped: [],
  lastScanAt: null,
};

export default function VariantGroupsConfig() {
  const navigate = useNavigate();
  const toast = useToast();
  const storeId = localStorage.getItem('promonube_store_id');

  useEffect(() => {
    if (!ALLOWED_STORE_IDS.includes(String(storeId))) navigate('/dashboard');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [detectedColors, setDetectedColors] = useState([]);
  const [colorFilter, setColorFilter] = useState('');

  const loadConfig = useCallback(async () => {
    if (!ALLOWED_STORE_IDS.includes(String(storeId))) return;
    try {
      const res = await apiRequest(`/api/variant-groups-config?storeId=${storeId}`);
      if (res?.success && res.config) {
        setConfig({ ...DEFAULT_CONFIG, ...res.config });
        setDetectedColors(res.detectedColors || []);
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  const saveSettings = useCallback(async () => {
    setSaving(true);
    try {
      const res = await apiRequest('/api/variant-groups-config', {
        method: 'POST',
        body: JSON.stringify({ storeId, config }),
      });
      if (res?.success) toast.success('Configuración guardada');
      else toast.error(res?.message || 'Error al guardar');
    } catch (e) {
      toast.error('Error: ' + e.message);
    } finally {
      setSaving(false);
    }
  }, [storeId, config, toast]);

  // Colores que se ven en la tienda: lo cargado a mano en la paleta o, si no,
  // lo detectado por el backend a partir del nombre.
  const effectiveColors = (item) => {
    const override = config.colorPalette?.[item.key];
    return override ? [override.hex, override.hex2].filter(Boolean) : item.autoColors;
  };

  const setPaletteColor = (item, field, value) => setConfig(c => {
    const auto = item.autoColors;
    const current = c.colorPalette?.[item.key] || {
      hex: auto[0] || '#cccccc',
      ...(auto[1] ? { hex2: auto[1] } : {}),
    };
    const next = { ...current, [field]: value };
    if (value === null) delete next[field];
    return { ...c, colorPalette: { ...c.colorPalette, [item.key]: next } };
  });

  const [uploadingKey, setUploadingKey] = useState(null);

  const uploadPalettePhoto = async (item, file) => {
    if (!file) return;
    setUploadingKey(item.key);
    try {
      const dataUrl = await prepareSwatchPhoto(file);
      const res = await apiRequest('/api/upload-image-base64', {
        method: 'POST',
        body: JSON.stringify({ storeId, fileName: `${item.key.replace(/\s+/g, '-')}.jpg`, fileData: dataUrl, folder: 'variant-swatches' }),
      });
      if (!res?.success || !res.url) throw new Error('No pudimos subir la foto.');
      setPaletteColor(item, 'image', res.url);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setUploadingKey(null);
    }
  };

  const resetPaletteColor = (key) => setConfig(c => {
    const next = { ...c.colorPalette };
    delete next[key];
    return { ...c, colorPalette: next };
  });

  const paletteItems = detectedColors
    .filter(item => !colorFilter.trim() || item.label.toLowerCase().includes(colorFilter.trim().toLowerCase()))
    .sort((a, b) => (effectiveColors(a).length ? 1 : 0) - (effectiveColors(b).length ? 1 : 0) || b.count - a.count);

  const swatchBackground = (colors) => colors.length > 1
    ? `linear-gradient(135deg, ${colors[0]} 50%, ${colors[1]} 50%)`
    : colors[0];

  const [scanning, setScanning] = useState(false);
  const [proposal, setProposal] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);
  // selección editable: qué incluir de cada bucket propuesto
  const [includedNewGroupProducts, setIncludedNewGroupProducts] = useState({}); // { [groupKey]: Set(productId) }
  const [includedAdditions, setIncludedAdditions] = useState({}); // { [groupKey]: Set(productId) }
  const [includedRemovals, setIncludedRemovals] = useState({}); // { [groupKey]: Set(productId) }
  const [includedRestores, setIncludedRestores] = useState({}); // { [groupKey]: Set(productId) } excluidos a devolver
  const [groupTitleEdits, setGroupTitleEdits] = useState({}); // { [groupKey]: title }
  const [ungroupedAssignment, setUngroupedAssignment] = useState({}); // { [productId]: groupKey }

  const runScan = async () => {
    setScanning(true);
    try {
      const res = await apiRequest('/api/variant-groups/scan', {
        method: 'POST',
        body: JSON.stringify({ storeId }),
      });
      if (!res?.success) { toast.error(res?.message || 'Error al escanear'); return; }

      setProposal(res);
      setScanOpen(true);
      setIncludedNewGroupProducts(
        Object.fromEntries(res.newGroups.map(g => [g.groupKey, new Set(g.products.map(p => String(p.productId)))]))
      );
      setIncludedAdditions(
        Object.fromEntries(res.groupsWithAdditions.map(g => [g.groupKey, new Set(g.newProducts.map(p => String(p.productId)))]))
      );
      setIncludedRemovals(
        Object.fromEntries(res.removedFromCatalog.map(g => [g.groupKey, new Set(g.products.map(p => String(p.productId)))]))
      );
      setIncludedRestores({});
      setGroupTitleEdits(Object.fromEntries(res.newGroups.map(g => [g.groupKey, g.title])));
      setUngroupedAssignment({});
      toast.success(`Escaneo listo: ${res.newGroups.length} grupos nuevos, ${res.groupsWithAdditions.length} con novedades`);
    } catch (e) {
      toast.error('Error: ' + e.message);
    } finally {
      setScanning(false);
    }
  };

  const toggleInSet = (setter, groupKey, productId) => setter(prev => {
    const next = { ...prev };
    const current = new Set(next[groupKey] || []);
    const id = String(productId);
    if (current.has(id)) current.delete(id); else current.add(id);
    next[groupKey] = current;
    return next;
  });

  const allGroupKeysForAssignment = () => {
    const fromNew = (proposal?.newGroups || []).map(g => g.groupKey);
    const fromPublished = (proposal?.publishedGroups || []).map(g => g.groupKey);
    return [...new Set([...fromNew, ...fromPublished])];
  };

  const publishProposal = async () => {
    if (!proposal) return;

    const byKey = new Map((config.groups || []).map(g => [g.groupKey, {
      ...g,
      products: [...g.products],
      excludedProductIds: [...(g.excludedProductIds || [])],
    }]));

    // productos que quedan solos tras el merge (no se descartan, van a "sin agrupar")
    const orphans = [];

    // grupos nuevos aprobados
    for (const g of proposal.newGroups) {
      const included = includedNewGroupProducts[g.groupKey] || new Set();
      const products = g.products.filter(p => included.has(String(p.productId)));
      if (products.length < 2) {
        if (products.length === 1) orphans.push(products[0]);
        continue; // sin suficientes productos, no se publica
      }
      byKey.set(g.groupKey, {
        groupKey: g.groupKey,
        title: groupTitleEdits[g.groupKey] || g.title,
        hidden: false,
        excludedProductIds: [],
        products,
      });
    }

    // adiciones a grupos ya publicados
    for (const g of proposal.groupsWithAdditions) {
      const existing = byKey.get(g.groupKey);
      if (!existing) continue;
      const included = includedAdditions[g.groupKey] || new Set();
      const toAdd = g.newProducts.filter(p => included.has(String(p.productId)));
      const notIncluded = g.newProducts.filter(p => !included.has(String(p.productId)));
      existing.products = [...existing.products, ...toAdd];
      existing.excludedProductIds = [
        ...existing.excludedProductIds,
        ...notIncluded.map(p => String(p.productId)),
      ];
    }

    // productos que se habian quitado de un grupo y se devuelven
    const restoredIds = new Set();
    for (const g of proposal.excludedFromGroups || []) {
      const existing = byKey.get(g.groupKey);
      if (!existing) continue;
      const toRestore = includedRestores[g.groupKey] || new Set();
      for (const p of g.products) {
        const id = String(p.productId);
        if (!toRestore.has(id)) continue;
        if (!existing.products.some(x => String(x.productId) === id)) {
          existing.products.push({ productId: p.productId, sku: p.sku, name: p.name, image: p.image, url: p.url });
        }
        existing.excludedProductIds = existing.excludedProductIds.filter(x => String(x) !== id);
        restoredIds.add(id);
      }
    }

    // productos que ya no estan en el catalogo
    for (const g of proposal.removedFromCatalog) {
      const existing = byKey.get(g.groupKey);
      if (!existing) continue;
      const toRemove = includedRemovals[g.groupKey] || new Set();
      existing.products = existing.products.filter(p => !toRemove.has(String(p.productId)));
    }

    // sin agrupar asignados a mano a un grupo
    const successfullyAssignedIds = new Set();
    for (const [productId, targetKey] of Object.entries(ungroupedAssignment)) {
      if (!targetKey) continue;
      const target = byKey.get(targetKey);
      const source = proposal.ungrouped.find(p => String(p.productId) === productId);
      if (!target || !source) continue;
      if (!target.products.some(p => String(p.productId) === productId)) {
        target.products.push({ productId: source.productId, sku: source.sku, name: source.name, image: source.image, url: source.url });
      }
      successfullyAssignedIds.add(String(productId));
    }

    const finalGroups = [];
    for (const g of byKey.values()) {
      if (g.products.length >= 2) {
        finalGroups.push(g);
      } else if (g.products.length === 1) {
        orphans.push(g.products[0]);
      }
    }
    const finalUngrouped = [
      ...proposal.ungrouped.filter(p => !successfullyAssignedIds.has(String(p.productId)) && !restoredIds.has(String(p.productId))),
      ...orphans.map(p => ({ ...p, reason: 'single_product' })),
    ];

    try {
      const res = await apiRequest('/api/variant-groups/publish', {
        method: 'POST',
        body: JSON.stringify({ storeId, groups: finalGroups, ungrouped: finalUngrouped }),
      });
      if (res?.success) {
        toast.success('Grupos publicados');
        setProposal(null);
        loadConfig();
      } else {
        toast.error(res?.message || 'Error al publicar');
      }
    } catch (e) {
      toast.error('Error: ' + e.message);
    }
  };

  const [groupFilter, setGroupFilter] = useState('');
  // Las tarjetas de grupos publicados muestran solo el titulo; los productos
  // se despliegan al tocarlo (o al editar).
  const [expandedGroups, setExpandedGroups] = useState(() => new Set());
  const toggleExpandedGroup = (key) => setExpandedGroups(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const [editingGroupKey, setEditingGroupKey] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');

  const filteredGroups = config.groups.filter(g => {
    const q = groupFilter.trim().toLowerCase();
    if (!q) return true;
    return g.title.toLowerCase().includes(q) || g.groupKey.toLowerCase().includes(q) ||
      g.products.some(p => p.sku.toLowerCase().includes(q));
  });

  const persistGroups = async (nextGroups, nextUngrouped) => {
    try {
      const res = await apiRequest('/api/variant-groups/publish', {
        method: 'POST',
        body: JSON.stringify({ storeId, groups: nextGroups, ungrouped: nextUngrouped ?? config.ungrouped }),
      });
      if (res?.success) {
        setConfig(c => ({ ...c, groups: nextGroups, ungrouped: nextUngrouped ?? c.ungrouped }));
        toast.success('Grupo actualizado');
      } else {
        toast.error(res?.message || 'Error al guardar');
      }
    } catch (e) {
      toast.error('Error: ' + e.message);
    }
  };

  const toggleHidden = (groupKey) => {
    const next = config.groups.map(g => g.groupKey === groupKey ? { ...g, hidden: !g.hidden } : g);
    persistGroups(next);
  };

  const startEdit = (group) => { setEditingGroupKey(group.groupKey); setEditingTitle(group.title); };
  const cancelEdit = () => { setEditingGroupKey(null); setEditingTitle(''); };

  const saveTitle = (groupKey) => {
    const next = config.groups.map(g => g.groupKey === groupKey ? { ...g, title: editingTitle } : g);
    persistGroups(next);
    cancelEdit();
  };

  // Si sacar el producto deja el grupo con menos de 2 (ya no hay nada para
  // swatchear), el grupo se borra y el/los producto/s que quedaban sueltos
  // pasan a "sin agrupar" en vez de perderse silenciosamente.
  const removeProductFromGroup = (groupKey, productId) => {
    const orphans = [];
    const next = config.groups
      .map(g => {
        if (g.groupKey !== groupKey) return g;
        const remaining = g.products.filter(p => String(p.productId) !== String(productId));
        if (remaining.length < 2) orphans.push(...remaining);
        return {
          ...g,
          products: remaining,
          excludedProductIds: [...(g.excludedProductIds || []), String(productId)],
        };
      })
      .filter(g => g.products.length >= 2);
    const nextUngrouped = [
      ...config.ungrouped,
      ...orphans.map(p => ({ ...p, reason: 'single_product' })),
    ];
    persistGroups(next, nextUngrouped);
  };

  if (!ALLOWED_STORE_IDS.includes(String(storeId))) return null;

  if (loading) {
    return (
      <div className="page-container vg-page">
        <div className="vg-loading"><div className="vg-spinner" /><p>Cargando…</p></div>
      </div>
    );
  }

  return (
    <div className="page-container vg-page">
      <div className="vg-topbar">
        <button className="btn-back" onClick={() => navigate('/dashboard')}>
          <ArrowLeft size={16} /> Volver
        </button>
        <button className="vg-btn-save" onClick={saveSettings} disabled={saving}>
          <Save size={16} /> {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>

      <div className="vg-hero">
        <div className="vg-hero-icon"><Layers size={22} /></div>
        <div>
          <h1>Grupos de Variantes</h1>
          <p>Agrupa productos por color usando el SKU y mostrá swatches en la tienda.</p>
        </div>
      </div>

      <div className="config-section">
        <div className="section-header">
          <h2>General</h2>
          <label className="toggle-switch">
            <input type="checkbox" checked={!!config.enabled}
              onChange={e => setConfig(c => ({ ...c, enabled: e.target.checked }))} />
            <span className="toggle-slider"></span>
          </label>
        </div>
        <div className="vg-row">
          <label className="vg-check">
            <input type="checkbox" checked={config.showOnListing !== false}
              onChange={e => setConfig(c => ({ ...c, showOnListing: e.target.checked }))} /> Mostrar en listado
          </label>
          <label className="vg-check">
            <input type="checkbox" checked={config.showOnPDP !== false}
              onChange={e => setConfig(c => ({ ...c, showOnPDP: e.target.checked }))} /> Mostrar en ficha de producto
          </label>
          <label className="vg-check" title="Los productos ocultos dan 404 en la tienda. Se revisa cada 10 minutos.">
            <input type="checkbox" checked={config.hideUnpublished !== false}
              onChange={e => setConfig(c => ({ ...c, hideUnpublished: e.target.checked }))} /> No mostrar productos ocultos como variante
          </label>
          <div className="vg-field">
            <label>Círculo de variante</label>
            <select value={config.swatchMode} onChange={e => setConfig(c => ({ ...c, swatchMode: e.target.value }))}>
              <option value="image">Foto del producto</option>
              <option value="color">Color</option>
            </select>
          </div>
          {config.swatchMode !== 'color' && (
            <div className="vg-field" title="Separados por coma. Ej: M, BCV">
              <label>Color solo en SKU que empiezan con</label>
              {/* Se guarda tal cual se tipea (con comas); el backend lo limpia. */}
              <input type="text" placeholder="Ej: M"
                value={(config.colorSkuPrefixes || []).join(',')}
                onChange={e => setConfig(c => ({ ...c, colorSkuPrefixes: e.target.value ? e.target.value.split(',') : [] }))} />
            </div>
          )}
          <div className="vg-field">
            <label>Tamaño de swatch</label>
            <select value={config.swatchSize} onChange={e => setConfig(c => ({ ...c, swatchSize: e.target.value }))}>
              <option value="sm">Chico</option>
              <option value="md">Mediano</option>
              <option value="lg">Grande</option>
            </select>
          </div>
        </div>
        <p className="vg-hint">
          {config.lastScanAt ? 'Último escaneo publicado.' : 'Todavía no escaneaste el catálogo.'}
        </p>
      </div>

      <Collapsible title="Paleta de colores"
        meta={detectedColors.length ? `${detectedColors.length} colores` : ''}>
        <p className="vg-hint">
          El color se detecta del nombre de cada producto (ej. "Mesa Brooklyn <b>Negro</b> 1,20 mts").
          Es aproximado: ajustalo acá y se aplica a todos los productos con ese color.
          Si un color no se reconoce, en la tienda se sigue mostrando la foto.
          {config.swatchMode !== 'color' && ' Se usa cuando el círculo está en modo "Color" o en los SKU elegidos arriba.'}
        </p>

        {detectedColors.length === 0 ? (
          <p className="vg-hint">Publicá grupos para ver sus colores.</p>
        ) : (
          <>
            <input
              type="text"
              className="vg-search"
              placeholder="Buscar color…"
              value={colorFilter}
              onChange={e => setColorFilter(e.target.value)}
            />
            <div className="vg-palette">
              {paletteItems.map(item => {
                const colors = effectiveColors(item);
                const edited = !!config.colorPalette?.[item.key];
                const photo = config.colorPalette?.[item.key]?.image;
                return (
                  <div key={item.key} className="vg-palette-row">
                    {photo
                      ? <span className="vg-palette-swatch" style={{ background: `url(${photo}) center / cover` }} />
                      : colors.length > 0
                      ? <span className="vg-palette-swatch" style={{ background: swatchBackground(colors) }} />
                      : <span className="vg-palette-swatch vg-palette-swatch--image"
                          style={item.sampleImage ? { backgroundImage: `url(${item.sampleImage})` } : undefined} />}
                    <div className="vg-palette-name">
                      <strong>{item.label}</strong>
                      <span className="vg-hint">
                        {item.count} {item.count === 1 ? 'producto' : 'productos'}
                        {colors.length === 0 && ' · sin color, se muestra la foto'}
                        {edited && ' · editado'}
                      </span>
                    </div>
                    <input type="color" value={colors[0] || '#cccccc'}
                      onChange={e => setPaletteColor(item, 'hex', e.target.value)} />
                    {colors[1] ? (
                      <>
                        <input type="color" value={colors[1]}
                          onChange={e => setPaletteColor(item, 'hex2', e.target.value)} />
                        <button className="btn-back" onClick={() => setPaletteColor(item, 'hex2', null)}>Quitar 2º</button>
                      </>
                    ) : (
                      <button className="btn-back" onClick={() => setPaletteColor(item, 'hex2', '#ffffff')}>+ 2º color</button>
                    )}
                    {photo ? (
                      <button className="btn-back" onClick={() => setPaletteColor(item, 'image', null)}>Quitar foto</button>
                    ) : (
                      <label className="btn-back vg-palette-upload" title="Foto de la textura (madera, tela...). Se recorta en cuadrado.">
                        {uploadingKey === item.key ? 'Subiendo…' : 'Subir foto'}
                        <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploadingKey === item.key}
                          onChange={e => { uploadPalettePhoto(item, e.target.files[0]); e.target.value = ''; }} />
                      </label>
                    )}
                    {edited && (
                      <button className="btn-back" onClick={() => resetPaletteColor(item.key)}>Restablecer</button>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="vg-hint">Los cambios de la paleta se guardan con el botón Guardar de arriba.</p>
          </>
        )}
      </Collapsible>

      <Collapsible title="Escanear y revisar"
        open={scanOpen} onToggle={setScanOpen}
        meta={proposal ? 'propuesta lista para revisar' : ''}
        actions={(
          <button className="vg-btn-save" onClick={runScan} disabled={scanning}>
            {scanning ? 'Leyendo catálogo…' : 'Escanear productos'}
          </button>
        )}>
        {!proposal && (
          <p className="vg-hint">Corré un escaneo para ver la propuesta de agrupado por SKU.</p>
        )}

        {proposal && (
          <div className="vg-review">
            {/* Cada bloque de la propuesta arranca cerrado: con catalogos
                grandes son cientos de tarjetas. */}
            <Collapsible sub title="Grupos nuevos" meta={String(proposal.newGroups.length)} hidden={!proposal.newGroups.length}>
            {proposal.newGroups.map(g => (
              <div key={g.groupKey} className="vg-group-card">
                <div className="vg-group-card-head">
                  <input
                    type="text"
                    value={groupTitleEdits[g.groupKey] ?? g.title}
                    onChange={e => setGroupTitleEdits(prev => ({ ...prev, [g.groupKey]: e.target.value }))}
                  />
                  <span className="vg-tag vg-tag--new">Grupo nuevo · {g.groupKey}</span>
                </div>
                <div className="vg-prod-chips">
                  {g.products.map(p => {
                    const included = (includedNewGroupProducts[g.groupKey] || new Set()).has(String(p.productId));
                    return (
                      <label key={p.productId} className={`vg-chip ${included ? '' : 'vg-chip--off'}`}>
                        <input type="checkbox" checked={included}
                          onChange={() => toggleInSet(setIncludedNewGroupProducts, g.groupKey, p.productId)} />
                        {p.image && <img src={p.image} alt="" />}
                        <span>{p.name} · {p.sku}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
            </Collapsible>

            <Collapsible sub title="Productos nuevos en grupos existentes" meta={String(proposal.groupsWithAdditions.length)} hidden={!proposal.groupsWithAdditions.length}>
            {proposal.groupsWithAdditions.map(g => (
              <div key={g.groupKey} className="vg-group-card">
                <div className="vg-group-card-head">
                  <strong>{g.title}</strong>
                  <span className="vg-tag vg-tag--addition">Productos nuevos para este grupo · {g.groupKey}</span>
                </div>
                <div className="vg-prod-chips">
                  {g.existingProducts.map(p => (
                    <span key={p.productId} className="vg-chip vg-chip--static">
                      {p.image && <img src={p.image} alt="" />}
                      <span>{p.name} · {p.sku}</span>
                    </span>
                  ))}
                  {g.newProducts.map(p => {
                    const included = (includedAdditions[g.groupKey] || new Set()).has(String(p.productId));
                    return (
                      <label key={p.productId} className={`vg-chip vg-chip--highlight ${included ? '' : 'vg-chip--off'}`}>
                        <input type="checkbox" checked={included}
                          onChange={() => toggleInSet(setIncludedAdditions, g.groupKey, p.productId)} />
                        {p.image && <img src={p.image} alt="" />}
                        <span>{p.name} · {p.sku}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
            </Collapsible>

            {(proposal.excludedFromGroups || []).length > 0 && (
              <Collapsible sub title="Quitados de un grupo" meta={String(proposal.excludedFromGroups.length)}>
              <p className="vg-hint">Productos que en algún momento se sacaron de su grupo (o no se tildaron al sumarlos). Tildalos para devolverlos.</p>
              {proposal.excludedFromGroups.map(g => (
                <div key={g.groupKey} className="vg-group-card">
                  <div className="vg-group-card-head">
                    <strong>{g.title}</strong>
                    <span className="vg-tag">{g.groupKey}</span>
                  </div>
                  <div className="vg-prod-chips">
                    {g.products.map(p => {
                      const checked = (includedRestores[g.groupKey] || new Set()).has(String(p.productId));
                      return (
                        <label key={p.productId} className={`vg-chip vg-chip--highlight ${checked ? '' : 'vg-chip--off'}`}>
                          <input type="checkbox" checked={checked}
                            onChange={() => toggleInSet(setIncludedRestores, g.groupKey, p.productId)} />
                          {p.image && <img src={p.image} alt="" />}
                          <span>{p.name} · {p.sku} — devolver a "{g.title}"</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
              </Collapsible>
            )}

            {proposal.removedFromCatalog.length > 0 && (
              <Collapsible sub title="Ya no están en el catálogo" meta={String(proposal.removedFromCatalog.length)}>
              <div className="vg-group-card vg-group-card--warn">
                {proposal.removedFromCatalog.map(g => (
                  <div key={g.groupKey} className="vg-prod-chips">
                    {g.products.map(p => {
                      const checked = (includedRemovals[g.groupKey] || new Set()).has(String(p.productId));
                      return (
                        <label key={p.productId} className="vg-chip vg-chip--danger">
                          <input type="checkbox" checked={checked}
                            onChange={() => toggleInSet(setIncludedRemovals, g.groupKey, p.productId)} />
                          <span>{p.name} · {p.sku} — quitar del grupo "{g.title}"</span>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
              </Collapsible>
            )}

            {proposal.ungrouped.length > 0 && (
              <Collapsible sub title="Sin agrupar" meta={String(proposal.ungrouped.length)}>
              <div className="vg-group-card">
                <div className="vg-ungrouped-list">
                  {proposal.ungrouped.map(p => (
                    <div key={p.productId} className="vg-ungrouped-row">
                      {p.image && <img src={p.image} alt="" />}
                      <span className="vg-ungrouped-name">{p.name} · {p.sku || 'sin SKU'}</span>
                      <select
                        value={ungroupedAssignment[p.productId] || ''}
                        onChange={e => setUngroupedAssignment(prev => ({ ...prev, [p.productId]: e.target.value }))}
                      >
                        <option value="">Asignar a un grupo…</option>
                        {allGroupKeysForAssignment().map(key => (
                          <option key={key} value={key}>{key}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
              </Collapsible>
            )}

            <button className="vg-btn-save" onClick={publishProposal}>Publicar</button>
          </div>
        )}
      </Collapsible>

      <Collapsible title="Grupos publicados" meta={`${(config.groups || []).length} grupos`}>
        <input
          type="text"
          className="vg-search"
          placeholder="Buscar por título o SKU…"
          value={groupFilter}
          onChange={e => setGroupFilter(e.target.value)}
        />

        {filteredGroups.length === 0 && (
          <p className="vg-hint">Todavía no hay grupos publicados.</p>
        )}

        <div className="vg-published-list">
          {filteredGroups.map(g => (
            <div key={g.groupKey} className={`vg-published-card ${g.hidden ? 'vg-published-card--hidden' : ''}`}>
              <div className="vg-published-head">
                {editingGroupKey === g.groupKey ? (
                  <>
                    <input type="text" value={editingTitle} onChange={e => setEditingTitle(e.target.value)} />
                    <button className="vg-btn-launch" onClick={() => saveTitle(g.groupKey)}>Guardar</button>
                    <button className="vg-btn-remove" onClick={cancelEdit}>Cancelar</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="vg-collapse-title" aria-expanded={expandedGroups.has(g.groupKey)}
                      onClick={() => toggleExpandedGroup(g.groupKey)}>
                      <ChevronDown size={16} className={`vg-chevron ${expandedGroups.has(g.groupKey) ? 'is-open' : ''}`} />
                      <strong>{g.title}</strong>
                    </button>
                    <span className="vg-hint">{g.groupKey} · {g.products.length} productos</span>
                    <button className="btn-back" onClick={() => startEdit(g)}>Editar</button>
                    <button className="btn-back" onClick={() => toggleHidden(g.groupKey)}>
                      {g.hidden ? 'Mostrar' : 'Ocultar'}
                    </button>
                  </>
                )}
              </div>
              {(expandedGroups.has(g.groupKey) || editingGroupKey === g.groupKey) && (
              <div className="vg-prod-chips">
                {g.products.map(p => (
                  <span key={p.productId} className="vg-chip">
                    {p.image && <img src={p.image} alt="" />}
                    <span>{p.name} · {p.sku}</span>
                    {editingGroupKey === g.groupKey && (
                      <button className="vg-chip-remove" onClick={() => removeProductFromGroup(g.groupKey, p.productId)}>×</button>
                    )}
                  </span>
                ))}
              </div>
              )}
            </div>
          ))}
        </div>
      </Collapsible>
    </div>
  );
}
