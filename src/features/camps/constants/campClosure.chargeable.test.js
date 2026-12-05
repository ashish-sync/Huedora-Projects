import { describe, expect, it } from 'vitest';
import {
  buildClosureDetails,
  buildClosurePayload,
  isClosureDetailsReady,
} from './campClosure';

describe('execution cancel modal fields', () => {
  const executionCamp = {
    lifecycleStage: 'execution',
    chargeableStatus: 'Chargeable',
  };

  const baseReady = {
    closureType: 'Cancelled by Client',
    reasonCategory: 'Client Decision',
    subReason: 'client_cancelled',
    remarks: '',
    chargeableStatus: 'Chargeable',
    cancelledAtDate: '2026-12-05',
    cancelledAtTime: '14:30',
    cancellationSource: 'Call',
    cancellationSourceOther: '',
  };

  it('prefills When cancelled? from now and Chargeable Status from the camp', () => {
    const details = buildClosureDetails(executionCamp, 'execution');
    expect(details.chargeableStatus).toBe('Chargeable');
    expect(details.cancelledAtDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(details.cancelledAtTime).toMatch(/^\d{2}:\d{2}$/);
    expect(details.cancellationSource).toBe('');
  });

  it('requires When cancelled? and Source before confirming execution cancel', () => {
    expect(isClosureDetailsReady({
      ...baseReady,
      cancelledAtDate: '',
      cancelledAtTime: '',
    }, executionCamp, 'execution')).toBe(false);
    expect(isClosureDetailsReady({
      ...baseReady,
      cancellationSource: '',
    }, executionCamp, 'execution')).toBe(false);
    expect(isClosureDetailsReady({
      ...baseReady,
      cancellationSource: 'Others',
      cancellationSourceOther: '',
    }, executionCamp, 'execution')).toBe(false);
    expect(isClosureDetailsReady(baseReady, executionCamp, 'execution')).toBe(true);
  });

  it('requires Chargeable Status already set on the camp (not in the modal)', () => {
    expect(isClosureDetailsReady({
      ...baseReady,
      chargeableStatus: '',
    }, { lifecycleStage: 'execution', chargeableStatus: '' }, 'execution')).toBe(false);
  });

  it('includes cancellation time and source in the close payload', () => {
    const payload = buildClosurePayload({
      ...baseReady,
      cancellationSource: 'Others',
      cancellationSourceOther: 'SMS',
    }, executionCamp, 'execution');
    expect(payload.chargeableStatus).toBe('Chargeable');
    expect(payload.cancelledAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(payload.cancellationSource).toBe('Others');
    expect(payload.cancellationSourceOther).toBe('SMS');
  });

  it('keeps Cancelled by Tylo → Other reason when camp/stage are omitted', () => {
    const payload = buildClosurePayload({
      closureType: 'Cancelled by Tylo',
      reasonCategory: 'Other',
      subReason: 'other_mandatory_remarks',
      remarks: 'Duplicate Camp',
      chargeableStatus: 'Non-Chargeable',
    });
    expect(payload.closureType).toBe('Cancelled by Tylo');
    expect(payload.reasonCategory).toBe('Other');
    expect(payload.subReason).toBe('other_mandatory_remarks');
    expect(payload.closureRemarks).toBe('Duplicate Camp');
    expect(payload.chargeableStatus).toBe('Non-Chargeable');
  });

  it('does not require cancellation meta at assignment refuse', () => {
    const details = {
      closureType: 'Refused',
      reasonCategory: 'Request Issue',
      subReason: 'duplicate_request',
      remarks: '',
      chargeableStatus: '',
      cancelledAtDate: '',
      cancelledAtTime: '',
      cancellationSource: '',
    };
    expect(isClosureDetailsReady(details, { lifecycleStage: 'assignment' }, 'assignment')).toBe(true);
  });
});
