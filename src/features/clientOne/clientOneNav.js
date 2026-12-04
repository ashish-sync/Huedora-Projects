/** Client One portal navigation — primary client-facing sections. */
export const CLIENT_ONE_NAV = [
  { id: 'dashboard', label: 'Overview', feature: 'dashboard' },
  {
    id: 'camps',
    label: 'Camps',
    /** Visible if any camps-hub capability is on. */
    featuresAny: ['campTracker', 'deviceBooking', 'mis'],
  },
  { id: 'request-link', label: 'User Base', feature: 'campRequestLink' },
  { id: 'invoices', label: 'Incoming Docs', feature: 'invoices' },
  { id: 'purchase-orders', label: 'Outgoing Docs', feature: 'poUpload' },
];

/** Inner tabs under Camps (Register · Device booking). Reports folded into Register + Export. */
export const CAMPS_HUB_TABS = [
  { id: 'register', label: 'Register', featuresAny: ['campTracker', 'mis'] },
  { id: 'booking', label: 'Device booking', feature: 'deviceBooking' },
];

/** Legacy top-level tab ids → Camps hub. */
export const LEGACY_TAB_TO_CAMPS = Object.freeze({
  tracker: 'register',
  'device-booking': 'booking',
  mis: 'register',
  reports: 'register',
});

export const DEFAULT_FEATURES = Object.freeze({
  dashboard: true,
  campTracker: true,
  hcw: false,
  calendar: false,
  invoices: true,
  annexures: false,
  mis: true,
  campRequestLink: true,
  poUpload: true,
  deviceBooking: false,
  deviceBookingManage: false,
});

function featureOn(features, key) {
  if (features && Object.prototype.hasOwnProperty.call(features, key)) {
    return features[key] !== false;
  }
  return DEFAULT_FEATURES[key] !== false;
}

export function visibleNav(features = DEFAULT_FEATURES) {
  return CLIENT_ONE_NAV.filter((item) => {
    if (Array.isArray(item.featuresAny) && item.featuresAny.length) {
      return item.featuresAny.some((key) => featureOn(features, key));
    }
    return featureOn(features, item.feature);
  });
}

export function visibleCampsHubTabs(features = DEFAULT_FEATURES) {
  return CAMPS_HUB_TABS.filter((item) => {
    if (Array.isArray(item.featuresAny) && item.featuresAny.length) {
      return item.featuresAny.some((key) => featureOn(features, key));
    }
    return featureOn(features, item.feature);
  });
}

/** Register table + Export share one hub surface; Export needs `mis`. */
export function canExportCamps(features = DEFAULT_FEATURES) {
  return featureOn(features, 'mis');
}

export function canViewCampsRegister(features = DEFAULT_FEATURES) {
  return featureOn(features, 'campTracker');
}

export function defaultCampsHubTab(features = DEFAULT_FEATURES) {
  return visibleCampsHubTabs(features)[0]?.id || 'register';
}
