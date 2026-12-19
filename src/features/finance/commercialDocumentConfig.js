import {
  DOCUMENT_NUMBER_STANDARDS,
  creditNoteNumberExample,
  debitNoteNumberExample,
  deliveryChallanNumberExample,
  billOfSupplyNumberExample,
  invoiceNumberExample,
  proformaNumberExample,
  purchaseOrderNumberExample,
  quotationNumberExample,
} from './documentNumbering.js';

export { DOCUMENT_NUMBER_STANDARDS };

export const COMMERCIAL_DOC_TYPES = [
  {
    key: 'quotation',
    slug: 'quotation',
    label: 'Quotation',
    example: quotationNumberExample,
    apiBase: '/finance/quotations',
    pdfPath: (id) => `/finance/quotations/${id}/pdf`,
    previewPath: '/finance/quotations/preview',
  },
  {
    key: 'client_invoice',
    slug: 'invoice',
    label: 'Invoice',
    example: invoiceNumberExample,
    apiBase: '/finance/client-invoices',
    pdfPath: (id) => `/finance/client-invoices/${id}/pdf`,
    previewPath: '/finance/client-invoices/preview',
  },
  {
    key: 'purchase_order',
    slug: 'purchase-order',
    label: 'Purchase Order',
    example: purchaseOrderNumberExample,
    apiBase: '/finance/purchase-orders',
    pdfPath: (id) => `/finance/purchase-orders/${id}/pdf`,
    previewPath: '/finance/purchase-orders/preview',
  },
  {
    key: 'proforma',
    slug: 'proforma',
    label: 'Proforma Invoice',
    example: proformaNumberExample,
    apiBase: '/finance/proformas',
    pdfPath: (id) => `/finance/proformas/${id}/pdf`,
    previewPath: '/finance/proformas/preview',
  },
  {
    key: 'credit_note',
    slug: 'credit-note',
    label: 'Credit Note',
    example: creditNoteNumberExample,
    apiBase: '/finance/credit-notes',
    pdfPath: (id) => `/finance/credit-notes/${id}/pdf`,
    previewPath: '/finance/credit-notes/preview',
  },
  {
    key: 'debit_note',
    slug: 'debit-note',
    label: 'Debit Note',
    example: debitNoteNumberExample,
    apiBase: '/finance/debit-notes',
    pdfPath: (id) => `/finance/debit-notes/${id}/pdf`,
    previewPath: '/finance/debit-notes/preview',
  },
  {
    key: 'delivery_challan',
    slug: 'delivery-challan',
    label: 'Delivery Challan',
    example: deliveryChallanNumberExample,
    apiBase: '/finance/delivery-challans',
    pdfPath: (id) => `/finance/delivery-challans/${id}/pdf`,
    previewPath: '/finance/delivery-challans/preview',
  },
  {
    key: 'bill_of_supply',
    slug: 'bill-of-supply',
    label: 'Bill of Supply',
    example: billOfSupplyNumberExample,
    apiBase: '/finance/bill-of-supplies',
    pdfPath: (id) => `/finance/bill-of-supplies/${id}/pdf`,
    previewPath: '/finance/bill-of-supplies/preview',
  },
];

export function docTypeBySlug(slug) {
  return COMMERCIAL_DOC_TYPES.find((t) => t.slug === slug) || null;
}

export function docTypeLabel(documentType) {
  return COMMERCIAL_DOC_TYPES.find((t) => t.key === documentType)?.label || documentType;
}
