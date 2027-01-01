import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import LocationCascade from '../../components/ui/LocationCascade.jsx';
import OtherAwareSelect from '../../components/ui/OtherAwareSelect.jsx';
import { DateInput } from '../../components/ui/DateInput.jsx';
import { istTodayIso } from '../../shared/istTime.js';
import { autocompleteOlaMaps } from '../../shared/olaMapsApi.js';
import { phoneInputValue } from '../../shared/validation.js';
import {
  HEALTHCARE_WORKER_PROFESSIONS,
  professionPicklistKey,
  professionsForCategory,
  resourceTypesForCategory,
} from '../agreements/contactPicklists.js';
import { CONTACT_KYC_ACCEPT_ATTR, CONTACT_KYC_HINT } from '../agreements/contactKycUpload.js';
import ServiceProviderProfile from '../agreements/ServiceProviderProfile.jsx';
import PublicOlaAddressAutocomplete from '../camps/requestForm/PublicOlaAddressAutocomplete.jsx';
import { emptyMasterPayload } from '../masters/masterCatalog.js';

const CATEGORIES = ['Resource', 'Client', 'Healthcare Worker'];
/** The Contact Directory keeps none of these for a client. */
const NOT_FOR_CLIENTS = [
  'address', 'googlePlaceId', 'latitude', 'longitude', 'pinCode', 'resourceType',
  'panNumber', 'aadhaarNumber', 'upiId', 'ifscCode', 'bankName', 'accountNumber',
];
const CREDENTIALS = [
  { name: 'panNumber', label: 'PAN Number', placeholder: 'ABCDE1234F', maxLength: 10, clean: (v) => v.toUpperCase().trim() },
  { name: 'aadhaarNumber', label: 'Aadhaar Number', placeholder: '12-digit Aadhaar', maxLength: 12, inputMode: 'numeric', clean: (v) => v.replace(/\D+/g, '') },
  { name: 'upiId', label: 'UPI ID', placeholder: 'name@upi', clean: (v) => v.replace(/\s+/g, '').toLowerCase() },
  { name: 'ifscCode', label: 'IFSC Code', placeholder: 'SBIN0001234', maxLength: 11, clean: (v) => v.toUpperCase().trim() },
  { name: 'bankName', label: 'Bank Name', placeholder: 'State Bank of India', clean: (v) => v },
  { name: 'accountNumber', label: 'Account Number', placeholder: 'Bank account number', inputMode: 'numeric', clean: (v) => v.replace(/\s+/g, '') },
];

/** Asks for a new contact with the fields, order and options of Contact Directory's own form.
 * Consent to WhatsApp greetings is recorded there, not in a request. */
export default function ContactRequestFields({ value, onChange }) {
  const category = value.contactCategory || '';
  const isClient = category === 'Client';
  const hasAssociation = category === 'Resource' || category === 'Healthcare Worker';
  const isProvider = category === 'Healthcare Worker' && value.resourceType === 'Service Provider';
  const onText = (name, clean = (v) => v) => (e) => onChange({ [name]: clean(e.target.value) });

  const pickCategory = (next) => {
    const blank = emptyMasterPayload('contacts');
    const cleared = next === 'Client' ? NOT_FOR_CLIENTS : ['organization'];
    onChange({
      contactCategory: next,
      ...Object.fromEntries(cleared.map((name) => [name, blank[name] ?? ''])),
      resourceType: resourceTypesForCategory(next).includes(value.resourceType) ? value.resourceType : '',
      profession: professionsForCategory(next).includes(value.profession) ? value.profession : '',
      providerEmployees: next === 'Healthcare Worker' ? value.providerEmployees || [] : [],
    });
  };

  return (
    <>
      <div className="field">
        <label htmlFor="contact-category">Contact Category *</label>
        <AdaptiveSelect id="contact-category" required value={category} onChange={(e) => pickCategory(e.target.value)}>
          <option value="">Select category…</option>
          {CATEGORIES.map((option) => <option key={option} value={option}>{option}</option>)}
        </AdaptiveSelect>
      </div>
      {hasAssociation ? (
        <div className="field">
          <label htmlFor="contact-association">Association *</label>
          <OtherAwareSelect
            id="contact-association"
            required
            picklistKey={category === 'Healthcare Worker' ? 'contact.hcwResourceType' : 'contact.resourceType'}
            source="contact-directory"
            options={resourceTypesForCategory(category)}
            value={value.resourceType || ''}
            onChange={(e) => onChange({
              resourceType: e.target.value,
              ...(e.target.value === 'Service Provider'
                ? { dateOfBirth: '' }
                : { providerEmployees: [] }),
            })}
          />
        </div>
      ) : null}
      {category ? (
        <div className="field">
          <label htmlFor="contact-profession">Profession / Role</label>
          <OtherAwareSelect
            id="contact-profession"
            picklistKey={professionPicklistKey(category)}
            source="contact-directory"
            options={professionsForCategory(category)}
            value={value.profession || ''}
            onChange={onText('profession')}
          />
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="contact-name">Full Name *</label>
        <input
          id="contact-name"
          required
          value={value.name || ''}
          onChange={onText('name')}
          placeholder={isProvider ? 'Agency / provider name' : 'Legal full name'}
        />
      </div>
      <div className="field">
        <label htmlFor="contact-email">Email ID</label>
        <input id="contact-email" type="email" value={value.email || ''} onChange={onText('email')} placeholder="name@example.com" />
      </div>
      <div className="field">
        <label htmlFor="contact-number">Contact Number *</label>
        <input
          id="contact-number"
          required
          inputMode="numeric"
          value={value.contact || ''}
          onChange={onText('contact', phoneInputValue)}
          placeholder="10-digit mobile number"
        />
      </div>
      {isClient ? (
        <div className="field">
          <label htmlFor="contact-organization">Organization Name *</label>
          <input
            id="contact-organization"
            required
            value={value.organization || ''}
            onChange={onText('organization')}
            placeholder="Client organization or company name"
          />
        </div>
      ) : null}
      {category && !isProvider ? (
        <DateInput
          label="Date of Birth"
          value={value.dateOfBirth || ''}
          min="1900-01-01"
          max={istTodayIso()}
          onChange={(dateOfBirth) => onChange({ dateOfBirth })}
        />
      ) : null}
      {category && !isClient ? (
        <div className={`field ${isProvider ? 'arq-span' : 'form-span-2'}`}>
          <label>Street Address</label>
          <PublicOlaAddressAutocomplete
            value={value.address || ''}
            selectedPlaceId={value.googlePlaceId || ''}
            lookup={{ autocomplete: autocompleteOlaMaps }}
            placeholder="Search or enter physical street address"
            onChange={(loc) => onChange({
              address: loc.campAddress ?? value.address,
              googlePlaceId: loc.googlePlaceId ?? '',
              latitude: loc.latitude ?? '',
              longitude: loc.longitude ?? '',
              ...(loc.addressManualEntry === false && loc.pinCode ? { pinCode: loc.pinCode } : {}),
            })}
          />
        </div>
      ) : null}
      {category ? (
        <div className="arq-flow">
          <LocationCascade
            required={isProvider}
            showDistrict={false}
            showPin={!isClient}
            pinFirst={!isClient}
            pinInputOnly={!isClient}
            pinRequired={false}
            labels={{ state: 'State', city: 'City / District' }}
            value={value}
            onChange={onChange}
          />
        </div>
      ) : null}
      {category && !isClient ? CREDENTIALS.map(({ name, label, clean, ...input }) => (
        <div className="field" key={name}>
          <label htmlFor={`contact-${name}`}>{label}</label>
          <input
            id={`contact-${name}`}
            autoComplete="off"
            spellCheck={false}
            value={value[name] || ''}
            onChange={onText(name, clean)}
            {...input}
          />
        </div>
      )) : null}
      {isProvider ? (
        <div className="field arq-span">
          <label>Employee Details</label>
          <ServiceProviderProfile
            form={{ providerEmployees: value.providerEmployees || [] }}
            professionOptions={HEALTHCARE_WORKER_PROFESSIONS}
            allowPendingUploads
            uploadAccept={CONTACT_KYC_ACCEPT_ATTR}
            uploadHint={CONTACT_KYC_HINT}
            onEmployeesChange={(providerEmployees) => onChange({ providerEmployees })}
          />
        </div>
      ) : null}
      {category && !isClient ? (
        <p className="muted arq-span" style={{ margin: 0 }}>
          Aadhaar, PAN, passbook, certificate and resume files are uploaded in Contact Directory once the contact is approved.
        </p>
      ) : null}
    </>
  );
}
