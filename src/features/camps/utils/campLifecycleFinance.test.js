import { describe, expect, it } from 'vitest';
import {
  campToForm,
  canEditLifecycleStage,
  canSaveCancelledOtherPayouts,
  canSurfaceCancelledOtherPayoutsEdit,
  preferredEditStageForCamp,
  canVisitLifecycleStage,
  computeLifecycleDerived,
  EXECUTION_STATUS,
  getExecutionFinanceBlockers,
  hasReachedLifecycleStage,
  isExecutionCancellationForFinance,
  isExecutionReadyForFinance,
} from '../constants/campLifecycle.js';
import { computeCampRevenueFromPricing } from './campClientMasterPricing.js';

describe('camp lifecycle finance transition', () => {
  it('allows visiting financial only when lifecycle is already financial', () => {
    expect(hasReachedLifecycleStage('execution', 'financial')).toBe(false);
    expect(canVisitLifecycleStage('execution', 'financial')).toBe(false);
    expect(canVisitLifecycleStage('financial', 'financial')).toBe(true);
  });

  it('detects execution ready for finance', () => {
    const completeCamp = {
      executionStatus: EXECUTION_STATUS.MARKED_EXECUTED,
      chargeableStatus: 'Chargeable',
      inTime: '09:00',
      attire: 'No Issues',
      outTime: '12:00',
      kmRoundTrip: 10,
      actualPatients: 5,
      rxCount: 2,
      executionDocuments: [
        { docType: 'doctor_form' },
        { docType: 'patient_form' },
      ],
      consumablesUsed: [
        { productId: 'p1', quantityUsed: 0, wastage: 0 },
      ],
    };
    const mapped = [{ productId: 'p1', itemName: 'Test Strip' }];

    expect(isExecutionReadyForFinance(completeCamp, mapped)).toBe(true);

    expect(
      getExecutionFinanceBlockers({
        ...completeCamp,
        executionDocuments: [{ docType: 'doctor_form' }],
      }, mapped),
    ).toEqual(['Upload at least one PF (patient form) document']);

    expect(
      getExecutionFinanceBlockers(completeCamp, mapped),
    ).toEqual([]);

    expect(
      getExecutionFinanceBlockers({
        ...completeCamp,
        consumablesUsed: [{ productId: 'p1', quantityUsed: '', wastage: '' }],
      }, mapped),
    ).toEqual(['Enter Usage and Wastage for Test Strip (use 0 if none)']);
  });

  it('lets every user save Other Payouts on cancelled-by camps, including after Payment Done', () => {
    const cancelledByClient = {
      executionStatus: 'Cancelled by Client',
      financePaymentStatus: '',
    };
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'financial',
      cancelledByClient,
    )).toBe(true);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'execution',
      { executionStatus: 'Cancelled by Tylo' },
    )).toBe(true);
    // Payment Done still blocks full financial edit for non-admins, but Other Payouts stays open
    // until Payment Confirmed.
    expect(canEditLifecycleStage(
      'cancelled',
      'financial',
      'financial',
      { ...cancelledByClient, financePaymentStatus: 'paid' },
      { isAdmin: false },
    )).toBe(false);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'financial',
      { ...cancelledByClient, financePaymentStatus: 'paid' },
    )).toBe(true);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'financial',
      { ...cancelledByClient, paymentSubmitStatus: 'payment_confirmed' },
    )).toBe(false);
    expect(canEditLifecycleStage(
      'executed',
      'financial',
      'financial',
      { paymentSubmitStatus: 'payment_confirmed' },
      { isAdmin: false },
    )).toBe(false);
    expect(canEditLifecycleStage(
      'executed',
      'financial',
      'financial',
      { paymentSubmitStatus: 'payment_confirmed' },
      { isAdmin: true },
    )).toBe(true);
    expect(canSaveCancelledOtherPayouts(
      'executed',
      'financial',
      'financial',
      { executionStatus: EXECUTION_STATUS.CAMP_COMPLETED },
    )).toBe(false);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'execution',
      'financial',
      cancelledByClient,
    )).toBe(false);
  });

  it('treats Cancelled by Tylo the same as Cancelled by Client for finance cancellation', () => {
    expect(isExecutionCancellationForFinance({ executionStatus: 'Cancelled by Tylo' })).toBe(true);
    expect(isExecutionCancellationForFinance({ executionStatus: 'Cancelled by Client' })).toBe(true);
    expect(isExecutionCancellationForFinance({
      executionStatus: EXECUTION_STATUS.CAMP_COMPLETED,
    })).toBe(false);
  });

  it('opens Cancelled by Tylo/Client Edit on Financial even when Manage working stage is Execution', () => {
    const cancelled = {
      status: 'cancelled',
      lifecycleStage: 'financial',
      executionStatus: 'Cancelled by Tylo',
      cancelledBy: 'khw',
    };
    expect(preferredEditStageForCamp(cancelled, 'execution')).toBe('financial');
    expect(preferredEditStageForCamp({
      ...cancelled,
      executionStatus: 'Cancelled by Client',
      cancelledBy: 'brand',
    }, 'execution')).toBe('financial');
    expect(preferredEditStageForCamp({
      status: 'approved',
      lifecycleStage: 'execution',
      executionStatus: 'Ongoing',
    }, 'execution')).toBe('execution');
  });

  it('surfaces Edit on Execution for existing/legacy cancelled camps regardless of lifecycleStage', () => {
    const legacyStuckOnExecution = {
      status: 'cancelled',
      lifecycleStage: 'execution',
      executionStatus: 'Cancelled by Client',
      cancelledBy: 'brand',
    };
    const legacyStuckOnRequest = {
      status: 'cancelled',
      lifecycleStage: 'request',
      assignmentRefusalReason: 'Cancelled by Tylo',
      cancelledBy: 'khw',
    };
    expect(canSurfaceCancelledOtherPayoutsEdit(legacyStuckOnExecution)).toBe(true);
    expect(canSurfaceCancelledOtherPayoutsEdit(legacyStuckOnRequest)).toBe(true);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'request',
      legacyStuckOnRequest,
    )).toBe(true);
    expect(canSurfaceCancelledOtherPayoutsEdit({
      status: 'cancelled',
      lifecycleStage: 'financial',
      paymentSubmitStatus: 'payment_confirmed',
      executionStatus: 'Cancelled by Tylo',
    })).toBe(false);
    expect(canSurfaceCancelledOtherPayoutsEdit({
      status: 'approved',
      executionStatus: 'Ongoing',
    })).toBe(false);
  });

  it('skips execution completion fields for Cancelled by Tylo/Client', () => {
    const cancelledCamp = {
      executionStatus: 'Cancelled by Client',
      chargeableStatus: 'Non-Chargeable',
    };
    expect(isExecutionReadyForFinance(cancelledCamp)).toBe(true);
    expect(getExecutionFinanceBlockers(cancelledCamp)).toEqual([]);
    expect(isExecutionCancellationForFinance(cancelledCamp)).toBe(true);
  });

  it('gives Admin super-access to reached stages after Financial / Payment Done', () => {
    const financial = { financePaymentStatus: '' };
    const paid = { financePaymentStatus: 'paid' };
    expect(canEditLifecycleStage('executed', 'request', 'financial', financial, { isAdmin: true })).toBe(true);
    expect(canEditLifecycleStage('executed', 'assignment', 'financial', financial, { isAdmin: true })).toBe(true);
    expect(canEditLifecycleStage('executed', 'execution', 'financial', financial, { isAdmin: true })).toBe(true);
    expect(canEditLifecycleStage('executed', 'execution', 'financial', paid, { isAdmin: true })).toBe(true);
    expect(canEditLifecycleStage('executed', 'request', 'financial', financial, { isAdmin: false })).toBe(false);
    expect(canEditLifecycleStage('executed', 'assignment', 'financial', financial, { isAdmin: false })).toBe(false);
    expect(canEditLifecycleStage('executed', 'execution', 'financial', paid, { isAdmin: false })).toBe(false);
    expect(canEditLifecycleStage('executed', 'financial', 'execution', financial, { isAdmin: true })).toBe(false);
  });

  it('recognizes legacy cancelled camps from assignment refusal reason', () => {
    const legacy = {
      status: 'cancelled',
      lifecycleStage: 'execution',
      assignmentRefusalReason: 'Cancelled by Tylo',
      executionStatus: 'Camp Ongoing',
    };
    expect(isExecutionCancellationForFinance(legacy)).toBe(true);
    expect(getExecutionFinanceBlockers(legacy)).toEqual([]);
  });

  it('hydrates sparse legacy camp documents without inventing travel or finance amounts', () => {
    const form = campToForm({
      _id: 'legacy1',
      campId: '26-01-legacy',
      status: 'executed',
      lifecycleStage: 'execution',
      kmRoundTrip: 22,
      // pre-kmRoundTripSource records omit these meta fields
    });
    expect(form.kmRoundTrip).toBe(22);
    expect(form.kmRoundTripSource).toBe('');
    expect(form.kmRoundTripEstimateKey).toBe('');
    expect(form.otherExpenses).toBe(0);
    expect(form.latitude).toBe('');
    expect(form.pincode).toBe('');
  });

  it('lets every user save Other Payouts on legacy cancelledBy markers and new executionStatus cancels', () => {
    const legacyBrandCancel = {
      cancelledBy: 'brand',
      financePaymentStatus: '',
    };
    const legacyKhwCancel = {
      cancelledBy: 'khw',
      financePaymentStatus: '',
    };
    const newStatusCancel = {
      executionStatus: 'Cancelled by Client',
      financePaymentStatus: '',
    };
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'financial',
      legacyBrandCancel,
    )).toBe(true);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'execution',
      legacyKhwCancel,
    )).toBe(true);
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'financial',
      newStatusCancel,
    )).toBe(true);
    // Generic cancel without Tylo/Client markers must not open Other Payouts
    expect(canSaveCancelledOtherPayouts(
      'cancelled',
      'financial',
      'financial',
      { executionStatus: 'Camp Ongoing', financePaymentStatus: '' },
    )).toBe(false);
  });

  it('replaces stale overtime $ that still matches scheduled-slot Extra hours', () => {
    const derived = computeLifecycleDerived({
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
      extraHours: 3,
      overtimeRevenue: 1200,
      campRevenue: 5000,
      travelRevenue: 0,
      otherRevenue: 0,
    }, {
      pricing: {
        campDuration: '4:00',
        otUnit: 400,
        executedCampUnit: 5000,
      },
    });
    expect(derived.extraHours).toBe(2);
    expect(derived.overtimeRevenue).toBe(800);
    expect(derived.totalRevenue).toBe(5800);
  });

  it('recomputes Extra hours for an existing camp from the Client Master snapshot', () => {
    const derived = computeLifecycleDerived({
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
      extraHours: 3,
      clientMasterCampDuration: '4:00',
    });
    expect(derived.totalHours).toBe(6);
    expect(derived.extraHours).toBe(2);
  });

  it('computes Extra hours from Client Master camp duration, not the scheduled slot', () => {
    const pricing = { campDuration: '4:00', otUnit: 400, executedCampUnit: 0 };
    const derived = computeLifecycleDerived({
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
    }, { pricing });
    expect(derived.totalHours).toBe(6);
    expect(derived.extraHours).toBe(2);
  });

  it('recomputes Extra hours when Out Time changes', () => {
    const pricing = { campDuration: '4:00' };
    expect(computeLifecycleDerived({
      inTime: '09:00',
      outTime: '13:00',
      durationHours: 3,
    }, { pricing }).extraHours).toBe(0);
    expect(computeLifecycleDerived({
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
    }, { pricing }).extraHours).toBe(2);
  });
});

describe('Financial revenue from Program Master', () => {
  const pricing = {
    campDuration: '4:00',
    otUnit: 400,
    executedCampUnit: 5000,
    cancelledCampUnit: 2000,
    minimumPatientCovered: 50,
    extPatientUnit: 10,
    minimumKmsCovered: 100,
    kmsUnit: 5,
  };

  it('zeros all revenue when Non-Chargeable + Executed on/after cutover', () => {
    const result = computeCampRevenueFromPricing({
      campDate: '2026-12-01',
      status: 'executed',
      executionStatus: 'Camp Completed',
      chargeableStatus: 'Non-Chargeable',
      totalHours: 6,
      actualPatients: 80,
      kmRoundTrip: 200,
    }, pricing);
    expect(result.campRevenue).toBe(0);
    expect(result.travelRevenue).toBe(0);
    expect(result.overtimeRevenue).toBe(0);
    expect(result.otherRevenue).toBe(0);
    expect(result.totalRevenue).toBe(0);
  });

  it('keeps OT for Non-Chargeable + Executed before cutover', () => {
    const result = computeCampRevenueFromPricing({
      campDate: '2026-11-30',
      status: 'executed',
      executionStatus: 'Camp Completed',
      chargeableStatus: 'Non-Chargeable',
      totalHours: 6,
    }, pricing);
    expect(result.campRevenue).toBe(0);
    expect(result.overtimeRevenue).toBe(800);
  });

  it('leaves Camp Revenue blank for Partial on/after cutover', () => {
    const result = computeCampRevenueFromPricing({
      campDate: '2026-12-01',
      status: 'executed',
      executionStatus: 'Camp Completed',
      chargeableStatus: 'Partial',
      totalHours: 6,
      actualPatients: 60,
      kmRoundTrip: 120,
    }, pricing);
    expect(result.campRevenue).toBe(0);
    expect(result.overtimeRevenue).toBe(800);
    expect(result.travelRevenue).toBe(100);
    expect(result.otherRevenue).toBe(100);
  });

  it('uses executed camp unit for Partial before cutover', () => {
    const result = computeCampRevenueFromPricing({
      campDate: '2026-11-30',
      status: 'executed',
      executionStatus: 'Camp Completed',
      chargeableStatus: 'Partial',
      totalHours: 4,
    }, pricing);
    expect(result.campRevenue).toBe(5000);
  });

  it('defaults Other Revenue from patient excess × Ext. Patient Unit', () => {
    const result = computeCampRevenueFromPricing({
      campDate: '2026-12-01',
      status: 'executed',
      executionStatus: 'Camp Completed',
      chargeableStatus: 'Chargeable',
      totalHours: 4,
      actualPatients: 60,
      kmRoundTrip: 80,
    }, pricing);
    expect(result.otherRevenue).toBe(100);
    expect(result.otherRevenuePatients).toBe(100);
  });

  it('does not use scheduled durationHours for Extra Hours on/after cutover', () => {
    expect(computeLifecycleDerived({
      campDate: '2026-12-01',
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
    }, { pricing: { campDuration: '4:00' } }).extraHours).toBe(2);

    // Missing Program Config duration after cutover → Extra Hours 0 (no durationHours fallback).
    expect(computeLifecycleDerived({
      campDate: '2026-12-01',
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
      clientMasterCampDuration: '',
    }).extraHours).toBe(0);
  });

  it('falls back to scheduled durationHours for Extra Hours before cutover when Program Config duration missing', () => {
    expect(computeLifecycleDerived({
      campDate: '2026-11-30',
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
      clientMasterCampDuration: '',
    }).extraHours).toBe(3);
  });

  it('allows Super Admin to edit Financial stage across payment confirmed, paid, and legacy cancelled states', () => {
    expect(canEditLifecycleStage(
      'executed',
      'financial',
      'financial',
      { paymentSubmitStatus: 'payment_confirmed', financePaymentStatus: 'paid' },
      { isSuperAdmin: true },
    )).toBe(true);
    expect(canEditLifecycleStage(
      'cancelled',
      'financial',
      'request',
      { executionStatus: 'Cancelled by Tylo' },
      { isSuperAdmin: true },
    )).toBe(true);
    expect(canEditLifecycleStage(
      'cancelled',
      'financial',
      'request',
      { executionStatus: 'Cancelled by Tylo' },
      { isAdmin: true, isSuperAdmin: false },
    )).toBe(false);
  });
});
