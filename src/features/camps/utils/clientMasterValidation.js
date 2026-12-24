import { isValidCampMethod } from '../constants/campNames';
import { emailListError, phoneError } from '../../../shared/validation.js';
import { normalizeHealthcareWorkers } from './healthcareWorkers.js';
import { parseBookingNoticeHours } from './campAdvanceBooking.js';
import {
  CAMP_TERMS,
  campTermsFieldsFromRecord,
  normalizeCampTerms,
  parsePoNetValue,
} from './clientMasterPo.js';

const DURATION_PATTERN = /^(\d{1,2}):([0-5]\d)$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Program Booking Notice — matches public camp request advance-booking default. */
export const DEFAULT_BOOKING_NOTICE = 'Minimum 18 working hours';

function validateOptionalDate(value, label, errors, field) {
  const raw = String(value || '').trim();
  if (!raw) return;
  if (!DATE_PATTERN.test(raw)) {
    errors[field] = `${label} must be a valid date`;
  }
}

export function validateClientMasterForm(form) {
  const errors = {};

  const programName = String(form.programName || '').trim();
  if (!programName) {
    errors.programName = 'Program / division name is required';
  }

  const campType = String(form.campType || '').trim();
  if (!campType) {
    errors.campType = 'Camp type is required';
  }

  const clientName = String(form.clientName || '').trim();
  if (!clientName) {
    errors.clientName = 'Client name is required';
  } else if (clientName.length < 2) {
    errors.clientName = 'Client name must be at least 2 characters';
  } else if (clientName.length > 120) {
    errors.clientName = 'Client name must be 120 characters or less';
  }

  const clientCode = String(form.clientCode || '').trim();
  if (clientCode && !/^[A-Z0-9_-]{2,20}$/i.test(clientCode)) {
    errors.clientCode = 'Client code must be 2–20 letters, numbers, hyphen or underscore';
  }

  const stringLimits = {
    programName: 160,
    displayName: 120,
    campName: 120,
    campType: 80,
    spocName: 80,
    requestTimeline: 120,
    poNumber: 80,
  };

  Object.entries(stringLimits).forEach(([field, max]) => {
    const value = String(form[field] || '').trim();
    if (value && value.length > max) {
      errors[field] = `Must be ${max} characters or less`;
    }
  });

  const healthcareWorkers = normalizeHealthcareWorkers(form.healthcareWorker);
  if (healthcareWorkers.some((role) => role.length > 80)) {
    errors.healthcareWorker = 'Each role must be 80 characters or less';
  }

  const campName = String(form.campName || '').trim();
  if (!campName) {
    errors.campName = 'Method is required';
  } else if (!isValidCampMethod(campName)) {
    errors.campName = 'Select a valid method or specify Others';
  }

  const campDuration = String(form.campDuration || '').trim();
  if (campDuration && !DURATION_PATTERN.test(campDuration)) {
    errors.campDuration = 'Use duration format like 4:00 or 6:30';
  }

  const bookingNotice = String(form.requestTimeline || '').trim();
  if (bookingNotice && parseBookingNoticeHours(bookingNotice) == null) {
    errors.requestTimeline = "Booking Notice must state working hours or days, e.g. 'Minimum 18 working hours' or '2 working days' (max 360 hours)";
  }

  const spocNumber = String(form.spocNumber || '').trim();
  const spocPhoneError = phoneError(spocNumber, 'SPOC mobile number');
  if (spocPhoneError) {
    errors.spocNumber = spocPhoneError;
  }

  const spocEmailError = emailListError(form.spocEmail, 'SPOC email address');
  if (spocEmailError) {
    errors.spocEmail = spocEmailError;
  }

  const assignedEmailError = emailListError(form.assignedUserEmails, 'Assigned user email');
  if (assignedEmailError) {
    errors.assignedUserEmails = assignedEmailError;
  }

  const campTerms = normalizeCampTerms(form.campTerms);
  if (campTerms === CAMP_TERMS.PO_BASED) {
    const orders = Array.isArray(form.purchaseOrders) ? form.purchaseOrders : [];
    if (!orders.length) {
      errors.purchaseOrders = 'Add at least one PO, or choose a different Camp Terms type';
    }
    orders.forEach((row, index) => {
      const prefix = `purchaseOrders.${index}`;
      const poNetRaw = row?.poNetValue;
      if (poNetRaw !== '' && poNetRaw != null) {
        const poNet = parsePoNetValue(poNetRaw);
        if (Number.isNaN(poNet)) {
          errors[`${prefix}.poNetValue`] = 'Must be a valid amount';
        } else if (poNet < 0) {
          errors[`${prefix}.poNetValue`] = 'Must be zero or greater';
        } else if (poNet > 999999999999) {
          errors[`${prefix}.poNetValue`] = 'PO Net Value is too large';
        }
      }
      validateOptionalDate(row?.poIssueDate, 'Issue date', errors, `${prefix}.poIssueDate`);
      validateOptionalDate(row?.poExpiryDate, 'Expiry', errors, `${prefix}.poExpiryDate`);
      const issue = String(row?.poIssueDate || '').trim();
      const expiry = String(row?.poExpiryDate || '').trim();
      if (issue && expiry && issue > expiry) {
        errors[`${prefix}.poExpiryDate`] = 'Expiry must be on or after issue date';
      }
    });
  }

  if (campTerms === CAMP_TERMS.AGREEMENT_BASED) {
    validateOptionalDate(form.agreementStartDate, 'Start date', errors, 'agreementStartDate');
    validateOptionalDate(form.agreementEffectiveDate, 'Effective date', errors, 'agreementEffectiveDate');
    validateOptionalDate(form.agreementEndDate, 'End date', errors, 'agreementEndDate');
    const start = String(form.agreementStartDate || '').trim();
    const end = String(form.agreementEndDate || '').trim();
    if (start && end && start > end) {
      errors.agreementEndDate = 'End date must be on or after start date';
    }
  }

  const nonNegativeNumbers = [
    'executedCampUnit',
    'cancelledCampUnit',
    'otUnit',
    'minimumPatientCovered',
    'minimumKmsCovered',
    'extPatientUnit',
    'kmsUnit',
  ];

  nonNegativeNumbers.forEach((field) => {
    const raw = form[field];
    if (raw === '' || raw == null) return;
    const value = Number(raw);
    if (Number.isNaN(value)) {
      errors[field] = 'Must be a valid number';
    } else if (value < 0) {
      errors[field] = 'Must be zero or greater';
    } else if (!Number.isInteger(value)) {
      errors[field] = 'Must be a whole number';
    }
  });

  return errors;
}

export function hasValidationErrors(errors) {
  return Object.keys(errors || {}).length > 0;
}

export function recordToForm(record, { keepClientName = true, orgOptions = [] } = {}) {
  const clientRef = record.client;
  const clientId = typeof clientRef === 'object' && clientRef?._id
    ? clientRef._id
    : (clientRef || record.clientId || '');

  const billing = record.billing || record.client || {};
  const clientBrand = record.client?.portalBrandImage || null;
  const billerOrgProfileId = String(
    record.billerOrgProfileId
      || record.client?.billerOrgProfileId
      || '',
  ).trim();
  const orgMatch = (orgOptions || []).find(
    (org) => String(org._id || org.id) === billerOrgProfileId,
  );
  return {
    clientId: clientId ? String(clientId) : '',
    // Prefer live company name from nested client (source of truth after rename).
    clientName: keepClientName
      ? (String(record.client?.name || record.clientName || '').trim())
      : '',
    clientCode: record.clientCode || record.client?.code || '',
    billerOrgProfileId,
    billerOrgName: orgMatch?.name || orgMatch?.legalName || record.billerOrgName || '',
    billingAddress: String(billing.address || record.billingAddress || '').trim()
      ? (billing.address || record.billingAddress)
      : '',
    billingGstin: billing.gstin || record.billingGstin || '',
    billingPan: billing.pan || record.billingPan || '',
    billingStateName: billing.stateName || record.billingStateName || '',
    billingStateCode: billing.stateCode || record.billingStateCode || '',
    programName: record.programName || '',
    displayName: record.displayName || '',
    portalBrandImage: clientBrand || record.portalBrandImage || null,
    campName: record.campName || 'BMD',
    campType: record.campType || '',
    healthcareWorker: normalizeHealthcareWorkers(record.healthcareWorker),
    campDuration: record.campDuration || '4:00',
    formMasterId: record.formMasterId ? String(record.formMasterId) : '',
    formMasterName: record.formMasterName || record.form?.name || '',
    activityFormMasterId: record.activityFormMasterId ? String(record.activityFormMasterId) : '',
    activityFormMasterName: record.activityFormMasterName || record.activityForm?.name || '',
    digitalConsent: record.digitalConsent === true,
    testReport: record.testReport || 'optional',
    spocName: record.spocName || '',
    spocNumber: record.spocNumber || '',
    spocEmail: record.spocEmail || '',
    requestTimeline: String(record.requestTimeline || '').trim() || DEFAULT_BOOKING_NOTICE,
    assignedUserEmails: Array.isArray(record.assignedUserEmails)
      ? record.assignedUserEmails.join(', ')
      : (record.assignedUserEmails || ''),
    ...campTermsFieldsFromRecord(record),
    executedCampUnit: String(record.executedCampUnit ?? ''),
    cancelledCampUnit: String(record.cancelledCampUnit ?? ''),
    otUnit: String(record.otUnit ?? ''),
    minimumPatientCovered: String(record.minimumPatientCovered ?? ''),
    minimumKmsCovered: String(record.minimumKmsCovered ?? ''),
    extPatientUnit: String(record.extPatientUnit ?? ''),
    kmsUnit: String(record.kmsUnit ?? ''),
    mappedConsumables: Array.isArray(record.mappedConsumables) ? record.mappedConsumables : [],
    isActive: record.isActive !== false,
    updatedAt: record.updatedAt || '',
  };
}
