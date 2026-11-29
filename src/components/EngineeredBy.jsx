import { ENGINEERED_BY_LABEL, HUEDORA_WEBSITE_URL } from '../shared/brandAssets.js';

/**
 * Subtle HueDora credit. "HueDora" is semi-bold and links to the official site.
 * Layout footprint stays inline with surrounding chrome.
 */
export default function EngineeredBy({
  className = '',
  as: Tag = 'p',
  ...props
}) {
  return (
    <Tag
      className={['engineered-by', className].filter(Boolean).join(' ')}
      aria-label={ENGINEERED_BY_LABEL}
      {...props}
    >
      Engineered by{' '}
      <a
        className="engineered-by__link"
        href={HUEDORA_WEBSITE_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        HueDora
      </a>
      {' & Co.'}
    </Tag>
  );
}
