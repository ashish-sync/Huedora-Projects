/** Shared catalog for Master One hub + Request One “Master One Request”. */
import { emailError, phoneError } from '../../shared/validation.js';
import { PRODUCT_TYPES } from '../../shared/productTypes.js';

export { PRODUCT_TYPES };

export const MASTER_MODULES = [
  { id: 'inventory', label: 'Products' },
  { id: 'movement', label: 'Finance' },
  { id: 'document', label: 'Document One' },
  { id: 'camp', label: 'Camp One' },
];

export const PRODUCT_INVENTORY_TYPES = ['Asset', 'Inventory'];
export const GST_RATE_PRESETS = ['0', '5', '12', '18', '28'];
export const TRACKING_KINDS = ['None', 'Batch', 'Serial'];
export const DOCUMENT_TYPES = [
  'LEASE',
  'TEMPORARY_OWNERSHIP',
  'LETTER',
  'OTHER',
  'TYLO_TRAINING_CERTIFICATE',
];
export const SIGNING_TYPES = ['SIGNING', 'NON_SIGNING'];
export const SIGNATURE_ROLES = [
  'HR',
  'Director Finance',
  'CFO',
  'CEO',
  'Legal',
  'Asset Manager',
  'Procurement',
  'Operations',
  'Verifier',
  'Other',
];

/**
 * @typedef {{ name: string, label: string, required?: boolean, type?: string, options?: string[], source?: string, hideOnRequest?: boolean }} MasterField
 * @typedef {{ id: string, label: string, module: string, apiPath?: string, fields: MasterField[], dedicated?: boolean, embedded?: string, docxUpload?: boolean, signatureTyped?: boolean, fromContacts?: boolean, partyType?: string }} MasterEntity
 */

/** @type {MasterEntity[]} */
export const MASTER_ENTITIES = [
  {
    id: 'products',
    label: 'Products',
    module: 'inventory',
    apiPath: '/logistics/products',
    dedicated: true,
    fields: [
      { name: 'productType', label: 'Product type', required: true, type: 'select', options: PRODUCT_TYPES },
      { name: 'brand', label: 'Brand / Manufacturer', required: true },
      { name: 'model', label: 'Model/Variant/Name', required: true },
      { name: 'uomId', label: 'UOM', type: 'select', source: 'uoms' },
      { name: 'unitsPerPack', label: 'Units per pack' },
      { name: 'purchaseCost', label: 'Purchase cost' },
      { name: 'gstRate', label: 'GST / Tax (%)', type: 'select', options: GST_RATE_PRESETS },
      {
        name: 'inventoryType',
        label: 'Inventory type',
        type: 'select',
        options: PRODUCT_INVENTORY_TYPES,
      },
      { name: 'minStock', label: 'Minimum stock level' },
      { name: 'maxStock', label: 'Maximum stock level' },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },
  {
    id: 'vendors',
    label: 'Vendor Master',
    module: 'movement',
    apiPath: '/logistics/vendors',
    partyType: 'Vendor',
    fields: [
      { name: 'name', label: 'Legal Name', required: true },
      { name: 'supplyCategory', label: 'Supply Category', required: true },
      { name: 'contactName', label: 'Contact Name' },
      { name: 'phone', label: 'Contact Number' },
      { name: 'email', label: 'Email Address' },
      { name: 'address', label: 'Billing Address', type: 'textarea' },
      { name: 'pinCode', label: 'PIN Code' },
      { name: 'state', label: 'State' },
      { name: 'gstin', label: 'GSTIN' },
      { name: 'panCard', label: 'PAN Card' },
      { name: 'ifscCode', label: 'IFSC Code' },
      { name: 'bankName', label: 'Bank Name' },
      { name: 'accountNumber', label: 'Account Number' },
      { name: 'remarks', label: 'Remark' },
    ],
  },
  {
    id: 'parties',
    label: 'Suppliers & Vendors',
    module: 'movement',
    apiPath: '/logistics/parties',
    fromContacts: true,
    fields: [
      {
        name: 'partyType',
        label: 'Type',
        required: true,
        type: 'select',
        options: ['Supplier', 'Vendor'],
      },
      { name: 'name', label: 'Name', required: true },
      { name: 'contactName', label: 'Contact name' },
      { name: 'email', label: 'Email' },
      { name: 'phone', label: 'Phone' },
      { name: 'city', label: 'City' },
      { name: 'state', label: 'State' },
      { name: 'gstin', label: 'GSTIN' },
      { name: 'panCard', label: 'PAN Card' },
    ],
  },
  {
    id: 'expense-categories',
    label: 'Expense Master',
    module: 'movement',
    apiPath: '/logistics/expense-categories',
    fields: [
      { name: 'code', label: 'Code', required: true },
      { name: 'name', label: 'Expense Category', required: true },
    ],
  },
  {
    id: 'contacts',
    label: 'Contact Directory',
    module: 'document',
    apiPath: '/contacts',
    embedded: 'contacts',
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'email', label: 'Email' },
      { name: 'contact', label: 'Contact' },
      {
        name: 'contactCategory',
        label: 'Contact Category',
        required: true,
        type: 'select',
        options: ['Resource', 'Client', 'Healthcare Worker'],
      },
      {
        name: 'resourceType',
        label: 'Resource Type',
        type: 'select',
        // Options are category-aware (Resource vs Healthcare Worker incl. Service Provider).
        source: 'contact-resource-types',
      },
      {
        name: 'profession',
        label: 'Profession / Role',
        type: 'select',
        options: [
          'Technician',
          'Phlebotomist',
          'Dietician',
          'Doctor',
          'Nurse',
          'Physio',
          'Biomedical Engineer',
          'Project Manager',
          'Operations Executive',
          'Human Resources',
          'Finance',
          'IT Support',
          'Administration',
          'Procurement',
          'Other',
          'Product Manager',
          'Admin',
          'Sales Executive',
          'Service Engineer',
          'Finance Executive',
          'Owner / Proprietor',
        ],
      },
      { name: 'organization', label: 'Organization Name' },
      { name: 'city', label: 'City' },
      { name: 'state', label: 'State' },
      { name: 'address', label: 'Address', type: 'textarea' },
      { name: 'pinCode', label: 'PIN Code' },
      { name: 'panNumber', label: 'PAN Number' },
      { name: 'ifscCode', label: 'IFSC Code' },
      { name: 'bankName', label: 'Bank Name' },
      { name: 'accountNumber', label: 'Account Number' },
    ],
  },
  {
    id: 'templates',
    label: 'Document Templates',
    module: 'document',
    apiPath: '/templates/upload',
    embedded: 'templates',
    docxUpload: true,
    fields: [
      { name: 'name', label: 'Name of the template', required: true },
      { name: 'documentType', label: 'Document type', required: true, type: 'select', options: DOCUMENT_TYPES },
      { name: 'signingType', label: 'Signing', required: true, type: 'select', options: SIGNING_TYPES },
    ],
  },
  {
    id: 'signatures',
    label: 'Signatures',
    module: 'document',
    apiPath: '/signatures',
    embedded: 'signatures',
    signatureTyped: true,
    fields: [
      { name: 'name', label: 'Person name', required: true },
      { name: 'roleLabel', label: 'Role / designation', required: true, type: 'select', options: SIGNATURE_ROLES },
      { name: 'typedName', label: 'Typed signature', required: true },
      { name: 'email', label: 'Email' },
      { name: 'department', label: 'Department' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  {
    id: 'forms',
    label: 'Form Master',
    module: 'document',
    apiPath: '/forms',
    embedded: 'forms',
    fields: [
      { name: 'name', label: 'Form name', required: true },
      { name: 'code', label: 'Code', required: true },
      {
        name: 'category',
        label: 'Category',
        required: true,
        type: 'select',
        options: ['PUBLIC_CAMP_REQUEST', 'HCW_ACTIVITY', 'INTERNAL', 'OTHER'],
      },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },
  {
    id: 'pin-codes',
    label: 'PIN Geography',
    module: 'camp',
    apiPath: '/geo/pin-codes',
    embedded: 'pin-codes',
    fields: [
      { name: 'pinCode', label: 'PIN Code', required: true },
      { name: 'state', label: 'State', required: true },
      { name: 'zone', label: 'Zone' },
      { name: 'district', label: 'District', required: true },
    ],
  },
  {
    id: 'picklist-approvals',
    label: 'Picklist approvals',
    module: 'document',
    apiPath: '/picklists',
    embedded: 'picklist-approvals',
    fields: [],
  },
  {
    id: 'system-config',
    label: 'System Configuration',
    module: 'document',
    apiPath: '/rerouter',
    embedded: 'system-config',
    fields: [],
  },
];

/** Hub sidebar groups (mirrors LogisticsMasterPage layout + Document). */
export const MASTER_HUB_GROUPS = [
  {
    id: 'product-masters',
    label: 'Products',
    scope: 'inventory',
    entityIds: ['products'],
  },
  {
    id: 'finance-masters',
    label: 'Finance',
    scope: 'movement',
    entityIds: ['vendors', 'expense-categories'],
  },
  {
    id: 'document-masters',
    label: 'Document One',
    scope: 'document',
    entityIds: ['contacts', 'templates', 'signatures', 'forms', 'picklist-approvals', 'system-config'],
  },
  {
    id: 'camp-masters',
    label: 'Camp One',
    scope: 'camp',
    entityIds: ['client-masters', 'pin-codes'],
  },
];

export function getMasterEntity(id) {
  return MASTER_ENTITIES.find((e) => e.id === id) || null;
}

export function entitiesForModule(moduleId) {
  return MASTER_ENTITIES.filter((e) => e.module === moduleId);
}

export function validateMasterPayload(entityId, payload = {}) {
  const entity = getMasterEntity(entityId);
  if (!entity) return 'Unknown master type';
  for (const field of entity.fields) {
    if (!field.required) continue;
    const v = payload[field.name];
    if (v == null || String(v).trim() === '') {
      return `${field.label} is required`;
    }
  }
  if (entity.id === 'pin-codes') {
    const pin = String(payload.pinCode || '').replace(/\D+/g, '');
    if (!/^\d{6}$/.test(pin)) return 'PIN Code must be 6 digits';
    if (!String(payload.stateId || '').trim() && !String(payload.state || '').trim()) {
      return 'State is required';
    }
    if (!String(payload.districtId || '').trim() && !String(payload.district || '').trim()) {
      return 'District is required';
    }
  }
  if (entity.id === 'contacts') {
    const email = String(payload.email || '').trim();
    const phone = String(payload.contact || payload.phone || '').trim();
    const category = String(payload.contactCategory || '').trim();
    if (!email && !phone) return 'Email or phone is required for a contact';
    if (!category) return 'Contact Category is required';
    if (category === 'Resource' && !String(payload.resourceType || '').trim()) {
      return 'Resource Type is required for Resource contacts';
    }
    if (category === 'Healthcare Worker' && !String(payload.resourceType || '').trim()) {
      return 'Resource Type is required for Healthcare Worker contacts';
    }
    if (category === 'Client' && !String(payload.organization || '').trim()) {
      return 'Organization Name is required for Client';
    }
    if (
      category === 'Healthcare Worker'
      && String(payload.resourceType || '').trim() === 'Service Provider'
    ) {
      if (!phone) return 'Contact / mobile is required for Service Provider';
      if (!String(payload.state || '').trim()) {
        return 'State is required for Service Provider';
      }
      const employees = Array.isArray(payload.providerEmployees) ? payload.providerEmployees : [];
      for (let i = 0; i < employees.length; i += 1) {
        const emp = employees[i] || {};
        const empName = String(emp.name || '').trim();
        const empMobile = String(emp.mobile || emp.contact || '').trim();
        const empProfession = String(emp.profession || '').trim();
        if (!empName && !empMobile && !empProfession) continue;
        if (!empName) return `Employee ${i + 1}: full name is required`;
        if (!empMobile) return `Employee ${i + 1}: contact number is required`;
        const empPhoneErr = phoneError(empMobile);
        if (empPhoneErr) return `Employee ${i + 1}: ${empPhoneErr}`;
      }
    }
    if (email) {
      const err = emailError(email);
      if (err) return err;
    }
    if (phone) {
      const err = phoneError(phone);
      if (err) return err;
    }
  }
  return '';
}

export function emptyMasterPayload(entityId) {
  const entity = getMasterEntity(entityId);
  if (!entity) return {};
  const out = {};
  for (const f of entity.fields) {
    if (f.name === 'direction') out[f.name] = 'IN';
    else if (f.name === 'level') out[f.name] = 'Zone';
    else if (f.name === 'productType') out[f.name] = 'Medical Device';
    else if (f.name === 'inventoryType') out[f.name] = 'Asset';
    else if (f.name === 'partyType') out[f.name] = 'Supplier';
    else if (f.name === 'gstRate') out[f.name] = '18';
    else if (f.name === 'trackingKind') out[f.name] = 'Serial';
    else if (f.name === 'unitsPerPack') out[f.name] = '1';
    else if (f.name === 'documentType') out[f.name] = 'LEASE';
    else if (f.name === 'signingType') out[f.name] = 'SIGNING';
    else if (f.name === 'roleLabel') out[f.name] = 'HR';
    else out[f.name] = '';
  }
  if (entityId === 'contacts') {
    out.providerEmployees = [];
  }
  return out;
}
