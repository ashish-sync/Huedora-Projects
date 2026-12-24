import { STEP_NAMES } from '../camps/executor/stepNames.js';

/** What the worker does in each step, in the order of STEP_NAMES. */
const WHAT = [
  'Camp details and directions',
  'Live check-in selfie with location and In Time',
  'Doctor or another person agrees by WhatsApp code or signed paper form',
  'Age, gender, consent and the test fields below for each patient',
  'Product count and consumables used',
  'Doctor Form and Patient Form, an optional check-out selfie, then submit',
];

/** The fixed steps of the HCW Activity Form, shown while its format is being edited. */
export default function HcwActivitySteps() {
  return (
    <section className="form-master__settings form-master__steps">
      <h4 className="form-master__panel-title">Steps of the HCW Activity Form</h4>
      <p className="form-master-preview__hint">
        These steps stay the same for every camp. You choose the test fields in step 4; photo and file fields are not shown there.
        A programme uses this form when it is linked in Client Master and Digital Consent is on.
      </p>
      <ol aria-label="Steps of the HCW Activity Form">
        {STEP_NAMES.map((name, index) => (
          <li key={name}><strong>{name}</strong><span>{WHAT[index]}</span></li>
        ))}
      </ol>
    </section>
  );
}
