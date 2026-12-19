import { ArrowLeft, Columns2, Download, Minus, Plus, Printer, RefreshCw, Trash2 } from 'lucide-react';
export function IconBack() {
  return <ArrowLeft size={16} aria-hidden="true" />;
}

export function IconPrint() {
  return <Printer size={16} aria-hidden="true" />;
}

export function IconDownload() {
  return <Download size={16} aria-hidden="true" />;
}

export function IconRefresh() {
  return <RefreshCw size={16} aria-hidden="true" />;
}

export function IconTrash() {
  return <Trash2 size={16} aria-hidden="true" />;
}

export function IconZoomIn() {
  return <Plus size={14} aria-hidden="true" />;
}

export function IconZoomOut() {
  return <Minus size={14} aria-hidden="true" />;
}

export function IconPanel() {
  return <Columns2 size={16} aria-hidden="true" />;
}
