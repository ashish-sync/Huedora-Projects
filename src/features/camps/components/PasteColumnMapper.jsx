/**
 * Manual column mapping for Camp One paste Excel/CSV import.
 */
import DataTable, { CellStatus, CellText } from '../../../components/ui/DataTable.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';

const COLUMNS = [
  { key: 'column', label: 'File Column', render: (c) => <CellText>{c.header}</CellText> },
  { key: 'field', label: 'Matched Field', render: (c) => <CellText>{c.fieldLabel}</CellText> },
  {
    key: 'status',
    label: 'Status',
    render: (c) => (
      <CellStatus tone={c.status === 'mapped' ? 'ok' : 'warn'}>{c.status === 'mapped' ? 'Mapped' : 'Unmapped'}</CellStatus>
    ),
  },
];

export default function PasteColumnMapper({
  fields = [],
  headers = [],
  mapping = {},
  columnResults = [],
  onMappingChange,
  disabled = false,
}) {
  const unmappedHeaders = columnResults
    .filter((item) => item.status === 'unmapped')
    .map((item) => item.header);

  return (
    <div className="paste-column-mapper panel">
      <h4>Column mapping</h4>
      <p className="meta-text">
        Headers are matched automatically. Map any <strong>Unmapped</strong> columns below.
      </p>

      {unmappedHeaders.length ? (
        <FeedbackBanner variant="info">
          Unmapped file columns: {unmappedHeaders.join(', ')}
        </FeedbackBanner>
      ) : null}

      <div className="paste-column-mapper-grid">
        {fields.map((field) => (
          <label key={field.key} className="field">
            {field.label}
            {field.required ? ' *' : ''}
            <select
              value={mapping[field.key] || ''}
              disabled={disabled}
              onChange={(e) => onMappingChange?.({
                ...mapping,
                [field.key]: e.target.value,
              })}
            >
              <option value="">Unmapped</option>
              {headers.map((header) => (
                <option key={header} value={header}>{header}</option>
              ))}
            </select>
          </label>
        ))}
      </div>

      {columnResults.length ? (
        <DataTable label="Column mapping" columns={COLUMNS} rows={columnResults} rowKey={(c) => c.header} />
      ) : null}
    </div>
  );
}
