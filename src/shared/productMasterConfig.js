import {
  PRODUCT_TYPES,
  PRODUCT_CLASSIFICATIONS,
  PRODUCT_CATEGORY_KINDS,
  resolveProductType,
  resolveProductClassification,
  resolveProductCategoryKind,
  composeProductType,
  decomposeProductType,
} from './productTypes.js';

export {
  PRODUCT_TYPES,
  PRODUCT_CLASSIFICATIONS,
  PRODUCT_CATEGORY_KINDS,
  resolveProductType,
  resolveProductClassification,
  resolveProductCategoryKind,
  composeProductType,
  decomposeProductType,
};


/** Auto-generated product code prefixes by type. */
export const PRODUCT_TYPE_CODE_PREFIX = {
  'Medical Device': 'MD',
  'Non-Medical Device': 'NMD',
  Peripheral: 'PER',
  Consumable: 'CON',
  'Spare Part': 'SP',
  Document: 'DOC',
  Other: 'OTH',
};

export const PRODUCT_TYPE_CODE_HINTS = Object.fromEntries(
  Object.entries(PRODUCT_TYPE_CODE_PREFIX).map(([type, prefix]) => [type, `${prefix}0001`])
);

export const INVENTORY_CLASS_TYPES = ['Asset', 'Inventory'];

/**
 * Track Inventory By — single product-master setting (stored as trackingKind).
 * Quantity → None (qty-only); Batch / Serial Number drive warehouse & movements.
 */
export const INVENTORY_TRACKING_OPTIONS = [
  { value: 'None', label: 'Quantity' },
  { value: 'Batch', label: 'Batch' },
  { value: 'Serial', label: 'Serial Number' },
];

export const INVENTORY_TRACKING_LABELS = Object.fromEntries(
  INVENTORY_TRACKING_OPTIONS.map((o) => [o.value, o.label])
);

const TRACKING_ALIASES = {
  None: 'None',
  Quantity: 'None',
  Qty: 'None',
  Batch: 'Batch',
  Serial: 'Serial',
  'Serial Number': 'Serial',
  SerialNumber: 'Serial',
  'Batch + Serial': 'Serial',
  'Batch and Serial': 'Serial',
};

export function resolveInventoryTracking(raw, fallback = 'None') {
  const v = String(raw || '').trim();
  if (!v) return fallback;
  if (TRACKING_ALIASES[v]) return TRACKING_ALIASES[v];
  const hit = Object.entries(TRACKING_ALIASES).find(([k]) => k.toLowerCase() === v.toLowerCase());
  return hit?.[1] || fallback;
}

export function inventoryTrackingLabel(trackingKind) {
  return INVENTORY_TRACKING_LABELS[resolveInventoryTracking(trackingKind)] || 'Quantity';
}

/** Defaults for inventory tracking when product category (type) changes. */
export const TRACKING_DEFAULTS_BY_TYPE = {
  'Medical Device': 'Serial',
  'Non-Medical Device': 'Serial',
  Peripheral: 'Serial',
  Consumable: 'Batch',
  'Spare Part': 'Batch',
  Document: 'None',
  Other: 'None',
};

export const GST_RATE_PRESETS = [0, 5, 12, 18, 28];

/** Medical Device categories align with camp / hiring methods. */
export const MEDICAL_DEVICE_PRODUCT_CATEGORIES = [
  'BMD',
  'Neuro & Physio',
  'Uroflowmetery',
  'Diagnostics',
  'Dietician',
  'Others',
];

const MEDICAL_DEVICE_CATEGORY_ALIASES = {
  BMD: 'BMD',
  Diagnostics: 'Diagnostics',
  Diagnostic: 'Diagnostics',
  Daignostics: 'Diagnostics',
  Uroflowmetery: 'Uroflowmetery',
  Uroflowmetry: 'Uroflowmetery',
  Uroflow: 'Uroflowmetery',
  Dietician: 'Dietician',
  Dietitian: 'Dietician',
  'Neuro & Physio': 'Neuro & Physio',
  'Physio & Neuro': 'Neuro & Physio',
  'Physio & Nuero': 'Neuro & Physio',
  Others: 'Others',
  Other: 'Others',
  Therapeutic: 'Others',
  Monitoring: 'Others',
  Imaging: 'Others',
  Laboratory: 'Others',
  Surgical: 'Others',
  'Life Support': 'Others',
};

/** Product categories available per product type. */
export const PRODUCT_CATEGORIES_BY_TYPE = {
  'Medical Device': [...MEDICAL_DEVICE_PRODUCT_CATEGORIES],
  'Non-Medical Device': [
    'IT Equipment',
    'Office Equipment',
    'Facility Equipment',
    'Safety Equipment',
    'Furniture',
    'Other',
  ],
  Peripheral: [
    'Computer Peripheral',
    'Network Peripheral',
    'Medical Peripheral',
    'Printing Peripheral',
    'Other',
  ],
  Consumable: [
    'Medical Consumable',
    'Laboratory Consumable',
    'Office Consumable',
    'Chemical / Reagent',
    'PPE',
    'Other',
  ],
  'Spare Part': [
    'Mechanical Part',
    'Electronic Part',
    'Wear Part',
    'Consumable Kit',
    'Other',
  ],
  Document: [
    'Agreement',
    'Invoice',
    'Warranty',
    'Manual',
    'Certificate',
    'Form / Template',
    'Other',
  ],
  Other: ['General', 'Packaging', 'Marketing', 'Other'],
};

/** Defaults when product type changes in the form. */
export const PRODUCT_TYPE_DEFAULTS = {
  'Medical Device': {
    productCategory: 'BMD',
    inventoryType: 'Asset',
    expiryApplicable: false,
    warrantyMonths: '12',
  },
  'Non-Medical Device': {
    productCategory: 'IT Equipment',
    inventoryType: 'Asset',
    expiryApplicable: false,
    warrantyMonths: '12',
  },
  Peripheral: {
    productCategory: 'Computer Peripheral',
    inventoryType: 'Inventory',
    expiryApplicable: false,
    warrantyMonths: '6',
  },
  Consumable: {
    productCategory: 'Medical Consumable',
    inventoryType: 'Inventory',
    expiryApplicable: true,
    warrantyMonths: '',
  },
  'Spare Part': {
    productCategory: 'Mechanical Part',
    inventoryType: 'Inventory',
    expiryApplicable: false,
    warrantyMonths: '3',
  },
  Document: {
    productCategory: 'Form / Template',
    inventoryType: 'Inventory',
    expiryApplicable: false,
    warrantyMonths: '',
  },
  Other: {
    productCategory: 'General',
    inventoryType: 'Inventory',
    expiryApplicable: false,
    warrantyMonths: '',
  },
};

/** Allowed inventory class per product type (drives Asset Register vs stock). */
export const INVENTORY_TYPES_BY_PRODUCT_TYPE = {
  'Medical Device': ['Asset'],
  'Non-Medical Device': ['Asset'],
  Peripheral: ['Inventory'],
  Consumable: ['Inventory'],
  'Spare Part': ['Inventory'],
  Document: ['Inventory'],
  Other: ['Inventory'],
};

export function inventoryTypesForProduct(productType) {
  return INVENTORY_TYPES_BY_PRODUCT_TYPE[resolveProductType(productType)] || ['Inventory'];
}

export function isInventoryTypeLocked(productType) {
  return inventoryTypesForProduct(productType).length === 1;
}

export function resolveInventoryTypeForProduct(productType, raw) {
  const allowed = inventoryTypesForProduct(productType);
  const resolved = resolveInventoryClass(raw);
  if (resolved && allowed.includes(resolved)) return resolved;
  return allowed[0];
}

/** Apply type-driven defaults and constraints when type or related fields change. */
export function applyProductTypeRules(productType, current = {}) {
  const type = resolveProductType(productType) || 'Other';
  const defaults = PRODUCT_TYPE_DEFAULTS[type] || PRODUCT_TYPE_DEFAULTS.Other;
  const inventoryType = resolveInventoryTypeForProduct(type, current.inventoryType);
  const consumable = isConsumableType(type);
  const device = isDeviceType(type);
  const { classification, categoryKind } = decomposeProductType(
    type,
    current.productClassification
  );

  let expiryApplicable = current.expiryApplicable;
  if (consumable) expiryApplicable = true;
  else if (device) expiryApplicable = false;
  else if (expiryApplicable == null) expiryApplicable = defaults.expiryApplicable;

  return {
    productClassification: classification,
    productCategoryKind: categoryKind,
    productType: type,
    productCategory: (() => {
      const allowed = categoriesForType(type);
      const currentCat = String(current.productCategory || '').trim();
      if (currentCat && allowed.includes(currentCat)) return currentCat;
      return resolveProductCategory(type, defaults.productCategory);
    })(),
    inventoryType,
    expiryApplicable: !!expiryApplicable,
    trackingKind: TRACKING_DEFAULTS_BY_TYPE[type] || 'None',
    warrantyMonths: device ? current.warrantyMonths ?? defaults.warrantyMonths : '',
    reorderLevel: consumable ? current.reorderLevel ?? '' : '',
    unitsPerPack: consumable ? current.unitsPerPack ?? '1' : '1',
    associatedProductIds:
      device ? current.associatedProductIds || [] : [],
  };
}

/** Cascade change: Classification and/or Product Category → productType + defaults. */
export function applyClassificationCategoryChange(classification, categoryKind, current = {}) {
  const nextType = composeProductType(classification, categoryKind);
  return applyProductTypeRules(nextType, {
    ...current,
    productClassification: resolveProductClassification(classification) || 'Medical',
    productCategoryKind: resolveProductCategoryKind(categoryKind) || 'Other',
  });
}

export function isExpiryLocked(productType) {
  const t = resolveProductType(productType);
  return t === 'Consumable' || isDeviceType(t);
}

export function categoriesForType(productType) {
  return PRODUCT_CATEGORIES_BY_TYPE[resolveProductType(productType)] || PRODUCT_CATEGORIES_BY_TYPE.Other;
}

export function resolveMedicalDeviceCategory(raw) {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (MEDICAL_DEVICE_PRODUCT_CATEGORIES.includes(v)) return v;
  if (MEDICAL_DEVICE_CATEGORY_ALIASES[v]) return MEDICAL_DEVICE_CATEGORY_ALIASES[v];
  const hit = Object.entries(MEDICAL_DEVICE_CATEGORY_ALIASES).find(
    ([k]) => k.toLowerCase() === v.toLowerCase()
  );
  return hit?.[1] || '';
}

export function resolveProductCategory(productType, raw) {
  const type = resolveProductType(productType);
  const allowed = categoriesForType(type);
  const v = String(raw || '').trim();
  if (!v) return allowed[0] || '';
  if (allowed.includes(v)) return v;
  if (type === 'Medical Device') {
    const mapped = resolveMedicalDeviceCategory(v);
    if (mapped) return mapped;
  }
  return allowed.includes('Others') ? 'Others' : allowed.includes('Other') ? 'Other' : allowed[0] || v;
}

export function isConsumableType(productType) {
  return resolveProductType(productType) === 'Consumable';
}

export function isDeviceType(productType) {
  const t = resolveProductType(productType);
  return t === 'Medical Device' || t === 'Non-Medical Device';
}

export function showWarrantyField(productType) {
  return isDeviceType(productType);
}

export function showReorderLevelField(productType) {
  return isConsumableType(productType);
}

/**
 * Resolve selected association IDs against a catalog; keep selection order.
 * Missing rows get a placeholder so the UI can still list every link.
 */
export function resolveAssociatedProducts(selectedIds = [], catalog = []) {
  const byId = new Map();
  for (const p of catalog || []) {
    const id = String(p?._id || '').trim();
    if (id && id !== 'undefined') byId.set(id, p);
  }
  return (selectedIds || [])
    .map((id) => String(id || '').trim())
    .filter(Boolean)
    .map((id) => {
      const hit = byId.get(id);
      if (hit) return hit;
      return {
        _id: id,
        code: '',
        name: 'Unknown product',
        productType: '',
        productCategory: '',
        _missing: true,
      };
    });
}

/**
 * Catalog picker rows: selected first (always), then search matches up to searchLimit.
 * Selected IDs are never dropped by the search slice.
 */
export function buildAssociatedProductCandidates({
  catalog = [],
  selectedIds = [],
  editingId = '',
  allowedTypes = [],
  query = '',
  searchLimit = 80,
} = {}) {
  const allowed = new Set(allowedTypes || []);
  const selectedSet = new Set((selectedIds || []).map((id) => String(id)));
  const editId = String(editingId || '');
  const term = String(query || '').trim().toLowerCase();

  const eligible = (catalog || []).filter((p) => {
    const id = String(p?._id || '');
    if (!id || id === editId) return false;
    if (allowed.size && !allowed.has(resolveProductType(p.productType))) return false;
    return true;
  });

  const selected = resolveAssociatedProducts(selectedIds, catalog || []);

  const matches = eligible
    .filter((p) => !selectedSet.has(String(p._id)))
    .filter((p) => {
      if (!term) return true;
      const hay = [p.code, p.name, p.brand, p.model, p.productCategory]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(term);
    })
    .slice(0, Math.max(0, Number(searchLimit) || 80));

  return { selected, matches };
}

export function associatedProductTypesFor(productType) {
  const t = resolveProductType(productType);
  if (t === 'Medical Device' || t === 'Non-Medical Device') {
    return ['Peripheral', 'Consumable', 'Spare Part', 'Document', 'Other'];
  }
  return [];
}

export function suggestProductName(brand, model) {
  const b = String(brand || '').trim();
  const m = String(model || '').trim();
  if (b && m) return `${b} — ${m}`;
  return m || b || '';
}

/** Semicolon-joined labels for Excel / summaries. */
export function formatAssociatedProductLabels(products = [], field = 'code') {
  return (products || [])
    .map((p) => {
      if (field === 'name') {
        return String(p?.name || suggestProductName(p?.brand, p?.model) || '').trim();
      }
      return String(p?.[field] || '').trim();
    })
    .filter(Boolean)
    .join('; ');
}

export function validateProductForm(form) {
  if (!String(form.productClassification || '').trim()) {
    return 'Product Classification is required';
  }
  if (!PRODUCT_CLASSIFICATIONS.includes(resolveProductClassification(form.productClassification))) {
    return `Product Classification must be one of: ${PRODUCT_CLASSIFICATIONS.join(', ')}`;
  }
  if (!String(form.productCategoryKind || '').trim()) {
    return 'Product Category is required';
  }
  if (!PRODUCT_CATEGORY_KINDS.includes(resolveProductCategoryKind(form.productCategoryKind))) {
    return `Product Category must be one of: ${PRODUCT_CATEGORY_KINDS.join(', ')}`;
  }
  const productType =
    resolveProductType(form.productType) ||
    composeProductType(form.productClassification, form.productCategoryKind);
  if (!productType) return 'Product Classification and Category are required';
  if (!String(form.brand || '').trim()) return 'Brand - Manufacturer is required';
  if (!String(form.model || '').trim()) return 'Model - Variant is required';
  if (!String(form.name || '').trim()) return 'Display Name is required';
  if (!String(form.productCategory || '').trim()) return 'Method is required';
  const allowedCategories = categoriesForType(productType);
  if (!allowedCategories.includes(form.productCategory)) {
    return `Method must be one of: ${allowedCategories.join(', ')}`;
  }
  if (!String(form.inventoryType || '').trim()) return 'Inventory Type is required';
  const allowedInventory = inventoryTypesForProduct(productType);
  if (!allowedInventory.includes(form.inventoryType)) {
    return `${productType} must use Inventory Type: ${allowedInventory.join(', ')}`;
  }
  if (isDeviceType(productType) && form.inventoryType === 'Inventory') {
    return 'Medical Device and Non-Medical Device must be Inventory Type: Asset';
  }
  if (isConsumableType(productType) && !form.expiryApplicable) {
    return 'Consumables must have Expiry Applicable set to Yes';
  }
  if (isDeviceType(productType) && form.expiryApplicable) {
    return 'Medical Device and Non-Medical Device cannot have expiry tracking';
  }
  const tracking = resolveInventoryTracking(form.trackingKind);
  if (!['None', 'Batch', 'Serial'].includes(tracking)) {
    return 'Track Inventory By must be Quantity, Batch, or Serial Number';
  }
  if (isConsumableType(productType)) {
    const upp = Number(form.unitsPerPack);
    if (!Number.isFinite(upp) || upp < 1) return 'Units per Pack must be at least 1 for consumables';
  }
  const gst = Number(form.gstRate);
  if (!Number.isFinite(gst) || gst < 0 || gst > 100) return 'GST must be between 0 and 100';
  const cost = form.purchaseCost === '' ? 0 : Number(form.purchaseCost);
  if (!Number.isFinite(cost) || cost < 0) return 'Default Purchase Cost must be zero or greater';
  return '';
}

export function emptyProductForm() {
  const classification = 'Medical';
  const categoryKind = 'Device';
  const productType = composeProductType(classification, categoryKind);
  const defaults = PRODUCT_TYPE_DEFAULTS[productType];
  return {
    productClassification: classification,
    productCategoryKind: categoryKind,
    productType,
    productCategory: defaults.productCategory,
    brand: '',
    model: '',
    name: '',
    description: '',
    uomId: '',
    unitsPerPack: '1',
    purchaseCost: '',
    gstRate: '18',
    gstCustom: false,
    inventoryType: defaults.inventoryType,
    trackingKind: TRACKING_DEFAULTS_BY_TYPE[productType],
    expiryApplicable: defaults.expiryApplicable,
    warrantyMonths: defaults.warrantyMonths,
    reorderLevel: '',
    associatedProductIds: [],
    isActive: true,
    remarks: '',
  };
}

export function rowToForm(row) {
  const gst = Number(row.gstRate ?? 0);
  const gstCustom = !GST_RATE_PRESETS.includes(gst);
  const productType = resolveProductType(row.productType) || 'Other';
  const { classification, categoryKind } = decomposeProductType(
    productType,
    row.productClassification
  );
  const defaults = PRODUCT_TYPE_DEFAULTS[productType] || PRODUCT_TYPE_DEFAULTS.Other;
  return {
    productClassification: classification,
    productCategoryKind: categoryKind,
    productType,
    productCategory: resolveProductCategory(productType, row.productCategory || defaults.productCategory),
    brand: row.brand || row.manufacturer || '',
    model: row.model || row.partNumber || '',
    name: row.name || suggestProductName(row.brand, row.model || row.partNumber),
    description: row.description || '',
    uomId: row.uomId || '',
    unitsPerPack: String(row.unitsPerPack ?? 1),
    purchaseCost: row.standardCost ?? row.defaultPerUnitCost ?? '',
    gstRate: String(gst),
    gstCustom,
    inventoryType: resolveInventoryTypeForProduct(productType, row.inventoryType),
    trackingKind: resolveInventoryTracking(
      row.trackingKind,
      TRACKING_DEFAULTS_BY_TYPE[productType] || 'None'
    ),
    expiryApplicable: !!row.expiryApplicable,
    warrantyMonths: isDeviceType(productType)
      ? row.warrantyPeriodMonths != null && row.warrantyPeriodMonths !== ''
        ? String(row.warrantyPeriodMonths)
        : defaults.warrantyMonths
      : '',
    reorderLevel: isConsumableType(productType)
      ? row.reorderLevel ?? row.minStock ?? ''
      : '',
    associatedProductIds: Array.isArray(row.associatedProductIds)
      ? [...row.associatedProductIds]
      : Array.isArray(row.compatibleDeviceIds)
        ? []
        : [],
    isActive: row.isActive !== false,
    remarks: row.internalRemarks || '',
  };
}

export function formToPayload(form) {
  const productClassification =
    resolveProductClassification(form.productClassification) || 'Medical';
  const productCategoryKind =
    resolveProductCategoryKind(form.productCategoryKind) || 'Other';
  const productType =
    composeProductType(productClassification, productCategoryKind) ||
    resolveProductType(form.productType) ||
    'Other';
  const model = String(form.model || '').trim();
  const brand = String(form.brand || '').trim();
  const name = String(form.name || '').trim() || suggestProductName(brand, model);
  const trackingKind = resolveInventoryTracking(
    form.trackingKind,
    TRACKING_DEFAULTS_BY_TYPE[productType] || 'None'
  );
  return {
    productClassification,
    productCategoryKind,
    productType,
    productCategory: String(form.productCategory || '').trim(),
    brand,
    manufacturer: brand,
    model,
    partNumber: model,
    name,
    description: String(form.description || '').trim(),
    uomId: form.uomId || null,
    unitsPerPack: isConsumableType(productType)
      ? Math.max(1, Number(form.unitsPerPack) || 1)
      : 1,
    purchaseCost: form.purchaseCost === '' ? 0 : Number(form.purchaseCost),
    standardCost: form.purchaseCost === '' ? 0 : Number(form.purchaseCost),
    gstRate: form.gstRate === '' ? 0 : Number(form.gstRate),
    inventoryType: resolveInventoryTypeForProduct(productType, form.inventoryType),
    trackingKind,
    expiryApplicable: !!form.expiryApplicable,
    warrantyPeriodMonths: isDeviceType(productType)
      ? form.warrantyMonths === ''
        ? 0
        : Math.max(0, Number(form.warrantyMonths) || 0)
      : 0,
    calibrationRequired: false,
    calibrationFrequency: '',
    reorderLevel: isConsumableType(productType)
      ? form.reorderLevel === ''
        ? 0
        : Math.max(0, Number(form.reorderLevel) || 0)
      : 0,
    minStock: isConsumableType(productType)
      ? form.reorderLevel === ''
        ? 0
        : Math.max(0, Number(form.reorderLevel) || 0)
      : 0,
    associatedProductIds: Array.isArray(form.associatedProductIds)
      ? form.associatedProductIds.filter(Boolean)
      : [],
    isActive: form.isActive !== false,
    internalRemarks: String(form.remarks || '').trim(),
  };
}

const INVENTORY_CLASS_ALIASES = {
  Asset: 'Asset',
  Inventory: 'Inventory',
  'Multi-use': 'Asset',
  'Replacement Part for Asset': 'Inventory',
  'Accessory of Asset': 'Inventory',
  'Consumed by Device': 'Inventory',
};

export function resolveInventoryClass(raw) {
  const v = String(raw || '').trim();
  if (INVENTORY_CLASS_TYPES.includes(v)) return v;
  return INVENTORY_CLASS_ALIASES[v] || '';
}

export function productListLabel(row) {
  const code = row.code ? `${row.code} · ` : '';
  const name = row.name || suggestProductName(row.brand, row.model);
  return `${code}${name}`;
}
