import { useState } from 'react';
import { Eye, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CampAdminDeleteButton } from './CampAdminDeleteButton';
import { CampRowIconButton } from './CampRowIconButton';
import { CampFinanceViewModal } from './CampFinanceViewModal';

export function CampFinancialRowActions({
  camp,
  canEdit,
  editLabel = 'Edit payouts / financial',
  canDelete = false,
  onAction,
}) {
  const [financeOpen, setFinanceOpen] = useState(false);

  return (
    <>
      <div className="actions camp-row-actions camp-row-icon-actions">
        <CampRowIconButton
          icon={Eye}
          label="View payment status and UTR"
          variant="issues"
          onClick={() => setFinanceOpen(true)}
        />
        {canEdit && (
          <Link
            to={`/camp-one/manage/${camp._id}/edit`}
            className="camp-row-icon-btn camp-row-icon-btn--edit"
            title={editLabel}
            aria-label={editLabel}
          >
            <span className="camp-row-icon-btn__glyph" aria-hidden="true">
              <Pencil size={17} strokeWidth={2} />
            </span>
          </Link>
        )}
        <CampAdminDeleteButton canDelete={canDelete} campId={camp._id} onDelete={onAction} />
      </div>
      {financeOpen && (
        <CampFinanceViewModal
          camp={camp}
          onClose={() => setFinanceOpen(false)}
        />
      )}
    </>
  );
}
