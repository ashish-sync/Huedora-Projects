const FEATURES = [
  {
    id: 'camps',
    title: 'Camp Management',
    tone: 'blue',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M3.5 9.5h17M8 3.5v3M16 3.5v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M8 13h3.5M8 16.5h5.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'assets',
    title: 'Asset & Inventory',
    tone: 'violet',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.5 20 8l-8 4.5L4 8l8-4.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M4 12.2 12 16.7 20 12.2" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M4 16.4 12 20.9 20 16.4" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'docs',
    title: 'Documents & Agreements',
    tone: 'green',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 3.5h7.2L19.5 9v11.5A1.5 1.5 0 0 1 18 22H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M14 3.5V9h5.5M8.5 13h7M8.5 16.5h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'ops',
    title: 'Operations & Finance',
    tone: 'sky',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4.5 19.5h15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M7 16.5V11M12 16.5V7.5M17 16.5v-3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
  },
];

function Chevron() {
  return (
    <svg className="ll-feature__chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Brand-panel capability tiles — visual only (no navigation).
 */
export default function LoginFeatureTiles() {
  return (
    <ul className="ll-features" aria-label="TYLO One capabilities">
      {FEATURES.map((item) => (
        <li key={item.id} className={`ll-feature ll-feature--${item.tone}`}>
          <span className="ll-feature__icon" aria-hidden="true">
            {item.icon}
          </span>
          <span className="ll-feature__title">{item.title}</span>
          <Chevron />
        </li>
      ))}
    </ul>
  );
}
