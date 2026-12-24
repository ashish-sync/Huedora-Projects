/** Page a doctor, other person or patient opens from WhatsApp: read, agree or refuse, then show the code. */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { campConsentApi } from '../executor/campExecuteApi.js';
import '../executor/campExecute.css';
import './campConsentPage.css';

const WORDS = {
  en: {
    title: { patient: 'Consent for your health test', camp: 'Consent for a health camp' },
    guardian: 'If you are agreeing for a family member or a child, please read this with them.',
    agree: 'I agree',
    refuse: 'I do not agree',
    codeTitle: 'Tell this code to the healthcare worker',
    codeNote: 'Share it only with the healthcare worker at this camp.',
    declined: 'You did not agree. Nothing more is needed from you.',
    done: 'Your consent is recorded. Thank you.',
    onRecord: (y) => `This camp is covered by the consent you gave on ${y.agreedOn}. You do not need to do anything.`,
    yearly: (y) => `Your consent covers health camps for ${y.company} till ${y.validTill}.`,
    refuseCamp: 'I do not agree to this camp',
    stop: 'Stop using my consent for later camps',
    stopNote: 'You will be asked again at the next camp.',
    stopped: 'Done. You will be asked again before your consent is used for another camp.',
    other: 'हिन्दी',
  },
  hi: {
    title: { patient: 'आपकी स्वास्थ्य जाँच के लिए सहमति', camp: 'स्वास्थ्य शिविर के लिए सहमति' },
    guardian: 'यदि आप परिवार के सदस्य या बच्चे के लिए सहमति दे रहे हैं, तो कृपया इसे उनके साथ पढ़ें।',
    agree: 'मैं सहमत हूँ',
    refuse: 'मैं सहमत नहीं हूँ',
    codeTitle: 'यह कोड स्वास्थ्य कर्मी को बताएँ',
    codeNote: 'इसे केवल इस शिविर के स्वास्थ्य कर्मी को ही बताएँ।',
    declined: 'आपने सहमति नहीं दी। आपको और कुछ नहीं करना है।',
    done: 'आपकी सहमति दर्ज हो गई है। धन्यवाद।',
    onRecord: (y) => `यह शिविर आपकी ${y.agreedOn} को दी गई सहमति के अंतर्गत है। आपको कुछ नहीं करना है।`,
    yearly: (y) => `आपकी सहमति ${y.company} के स्वास्थ्य शिविरों पर ${y.validTill} तक लागू है।`,
    refuseCamp: 'मैं इस शिविर से सहमत नहीं हूँ',
    stop: 'आगे के शिविरों के लिए मेरी सहमति का उपयोग बंद करें',
    stopNote: 'अगले शिविर में आपसे फिर पूछा जाएगा।',
    stopped: 'हो गया। किसी और शिविर के लिए आपकी सहमति का उपयोग करने से पहले आपसे फिर पूछा जाएगा।',
    other: 'English',
  },
};

export default function CampConsentPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState('en');
  const words = WORDS[lang];

  useEffect(() => {
    let active = true;
    campConsentApi.load(token)
      .then((next) => { if (active) setData(next); })
      .catch((err) => { if (active) setError(err.message || 'This consent link is not active.'); });
    return () => { active = false; };
  }, [token]);

  async function save(action) {
    setBusy(true);
    setError('');
    try {
      setData(await action());
    } catch (err) {
      setError(err.message || 'Could not save your answer. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const answer = (agree) => save(() => campConsentApi.answer(token, agree));
  const withdraw = () => save(() => campConsentApi.withdraw(token));

  if (!data) {
    return (
      <div className="camp-execute__center">
        <p role={error ? 'alert' : undefined}>{error || 'Loading…'}</p>
      </div>
    );
  }

  const { camp, status } = data;
  return (
    <div className="camp-execute camp-consent-page" lang={lang}>
      <main className="camp-execute__body">
        <img className="camp-consent-page__logo" src="/brand/tylo-logo-small.jpg" alt="TYLO" width={140} height={48} />
        <section className="camp-execute__card">
          <h1 className="camp-execute__section-title">{words.title[data.role === 'patient' ? 'patient' : 'camp']}</h1>
          <p className="camp-execute__meta-value">{[camp.clinic, camp.city].filter(Boolean).join(', ')}</p>
          <p className="camp-consent-page__note">{[camp.date, camp.doctorName].filter(Boolean).join(' · ')}</p>
          <button type="button" className="camp-consent-page__link" lang={lang === 'en' ? 'hi' : 'en'} onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
            {words.other}
          </button>
        </section>
        {error ? <div className="camp-execute__error" role="alert">{error}</div> : null}
        {status === 'sent' ? (
          <section className="camp-execute__card">
            {data.role === 'patient' ? <p className="camp-consent-page__note">{words.guardian}</p> : null}
            <ul className="camp-consent-page__list">
              {data.text[lang].map((line) => <li key={line}>{line}</li>)}
            </ul>
          </section>
        ) : null}
        {status === 'sent' ? (
          <div className="camp-consent-page__buttons">
            <button type="button" className="camp-execute__btn primary" disabled={busy} onClick={() => answer(true)}>{words.agree}</button>
            <button type="button" className="camp-execute__btn secondary" disabled={busy} onClick={() => answer(false)}>{words.refuse}</button>
          </div>
        ) : null}
        {status === 'agreed' ? (
          <section className="camp-execute__card" aria-live="polite">
            <h2 className="camp-execute__section-title">{words.codeTitle}</h2>
            <p className="camp-consent-page__code">{data.code}</p>
            <p className="camp-consent-page__note">{words.codeNote}</p>
            <button type="button" className="camp-consent-page__link" disabled={busy} onClick={() => answer(false)}>{words.refuse}</button>
          </section>
        ) : null}
        {status === 'declined' ? (
          <section className="camp-execute__card" aria-live="polite">
            <p className="camp-execute__meta-value">{words.declined}</p>
            {data.stopped ? <p className="camp-consent-page__note">{words.stopped}</p> : null}
          </section>
        ) : null}
        {['verified', 'paper', 'on_record'].includes(status) ? (
          <div className="camp-execute__success" role="status">
            {data.stopped ? words.stopped : status === 'on_record' && data.yearly ? words.onRecord(data.yearly) : words.done}
          </div>
        ) : null}
        {data.yearly ? (
          <section className="camp-execute__card">
            <p className="camp-consent-page__note">{words.yearly(data.yearly)}</p>
            <button type="button" className="camp-execute__btn secondary" disabled={busy} onClick={withdraw}>
              {status === 'on_record' && !data.ended ? words.refuseCamp : words.stop}
            </button>
            <p className="camp-consent-page__note">{words.stopNote}</p>
          </section>
        ) : null}
      </main>
    </div>
  );
}
