import { useState } from 'react';
import { AlertTriangle, Briefcase, Check, ClipboardCopy, Eye, Info, Pencil, Trash2, UserCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CampFinanceViewModal } from './CampFinanceViewModal.jsx';
import { CampInfoDialog } from './CampRowInfoMenu.jsx';
import { canSurfaceCancelledOtherPayoutsEdit } from '../constants/campLifecycle.js';
import { isCampAssigned } from '../utils/campAssignmentActions.js';
import { copyCampAssignmentDetailsFromRecord } from '../utils/campAssignmentCopy.js';
import { buildCampHireRequestPath } from '../utils/campHireRequest.js';

const COPIED_FOR_MS = 3500;

/**
 * What a person can do with a camp in each working stage, for DataTable's `actions`.
 * Refusing or cancelling a camp happens inside Edit camp.
 *
 * @returns {{ actionsFor: (camp) => object[], dialogs: any }} render `dialogs` once on the page
 */
export function useCampRowActions({ stage, canEdit, canApprove, canDelete, hasPermission, onApprove, onAction }) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(null);
  const [infoCamp, setInfoCamp] = useState(null);
  const [financeCamp, setFinanceCamp] = useState(null);

  async function copyDetails(camp) {
    const result = await copyCampAssignmentDetailsFromRecord(camp);
    if (!result?.copied) return;
    const withForm = Boolean(result.activityFormUrl);
    const next = {
      id: camp._id,
      icon: withForm ? Check : AlertTriangle,
      label: withForm
        ? 'Copied with Activity Form'
        : result.activityFormError || 'Copied — Activity Form unavailable',
    };
    setCopied(next);
    window.setTimeout(() => setCopied((current) => (current === next ? null : current)), COPIED_FOR_MS);
  }

  function actionsFor(camp) {
    const to = `/camp-one/manage/${camp._id}/edit`;
    const closed = ['cancelled', 'rejected'].includes(camp.status);
    const assigned = isCampAssigned(camp);
    const edit = { key: 'edit', label: 'Edit camp', icon: Pencil, to };
    const mayEdit = hasPermission('camps:update');
    // Without Edit the same page opens read only.
    const view = !mayEdit && { key: 'view', label: 'View camp', icon: Eye, to };
    // The copied text carries a new Activity Form link, so it needs Edit.
    const copy = mayEdit && {
      key: 'copy',
      label: 'Copy details',
      icon: ClipboardCopy,
      ...(copied?.id === camp._id ? copied : null),
      primary: true,
      onClick: () => copyDetails(camp),
    };
    const remove = canDelete && {
      key: 'delete',
      label: 'Delete camp',
      icon: Trash2,
      danger: true,
      onClick: () => onAction(camp._id, 'delete'),
    };

    if (stage === 'request') {
      const blocked = camp.canApprove === false;
      return [
        camp.status === 'pending_review' && canApprove && {
          key: 'approve',
          label: 'Approve camp',
          icon: Check,
          primary: true,
          disabled: blocked,
          hint: blocked
            ? camp.approvalBlockers?.join?.(' · ') || 'Cannot approve yet — open camp details for more'
            : undefined,
          onClick: () => onApprove(camp),
        },
        { key: 'info', label: 'Camp details', icon: Info, onClick: () => setInfoCamp(camp) },
        canEdit(camp) && edit,
        view,
        remove,
      ];
    }

    if (stage === 'assignment') {
      return [
        canEdit(camp) && !closed && {
          ...edit,
          label: assigned ? 'Change healthcare worker' : 'Assign healthcare worker',
          icon: UserCheck,
          primary: !assigned,
        },
        camp.status === 'approved' && {
          key: 'hire',
          label: 'Raise hiring request in Request One',
          icon: Briefcase,
          onClick: () => navigate(buildCampHireRequestPath(camp)),
        },
        assigned && copy,
        view,
        remove,
      ];
    }

    // Cancelled by Tylo or Client: the camp is closed, but its other payouts can still be edited
    const payoutsOnly = mayEdit && !canEdit(camp) && canSurfaceCancelledOtherPayoutsEdit(camp);
    const editable = canEdit(camp) || payoutsOnly;

    if (stage === 'execution') {
      return [
        assigned && !closed && copy,
        editable && { ...edit, label: payoutsOnly ? 'Edit Other Payouts' : edit.label },
        view,
        remove,
      ];
    }

    return [
      {
        key: 'finance',
        label: 'View payment status and UTR',
        icon: Eye,
        primary: true,
        onClick: () => setFinanceCamp(camp),
      },
      editable && { ...edit, label: payoutsOnly ? 'Edit Other Payouts' : 'Edit payouts / financial' },
      view,
      remove,
    ];
  }

  return {
    actionsFor,
    dialogs: (
      <>
        {infoCamp ? (
          <CampInfoDialog
            camp={infoCamp}
            hasPermission={hasPermission}
            onAction={onAction}
            onClose={() => setInfoCamp(null)}
          />
        ) : null}
        {financeCamp ? <CampFinanceViewModal camp={financeCamp} onClose={() => setFinanceCamp(null)} /> : null}
      </>
    ),
  };
}
