import Button from '../../components/ui/Button.jsx';
import { tierGroupsForModule, tierIsOnInMatrix, tiersForModule } from './moduleAccessTiers.js';

/** The order rights are shown in, the same for every app. Any other right follows. */
const RIGHT_ORDER = ['requester', 'viewer', 'editor', 'approver', 'manager'];
const ALL = { id: 'all' };

function orderOf(tier) {
  const at = RIGHT_ORDER.indexOf(tier.id);
  return at < 0 ? RIGHT_ORDER.length : at;
}

const rightsOf = (app) => tiersForModule(app).filter((tier) => tier.id !== 'all');
const sameRights = (a = [], b = []) => a.length === b.length && a.every((id) => b.includes(id));

function RightChip({ tier, on, disabled, onChange, ariaLabel }) {
  return (
    <label className={`app-right${on ? ' is-on' : ''}`}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={onChange} aria-label={ariaLabel} />
      <span>
        {tier.label}
        {tier.team ? <small>{tier.team}</small> : null}
      </span>
    </label>
  );
}

/** One row per app, showing only the rights that app has. */
export default function AppAccessList({ modules, access, savedAccess, disabled = false, onToggle }) {
  const apps = modules.filter((app) => rightsOf(app).length);
  const opened = apps.filter((app) => access[app.id]?.length).length;

  return (
    <>
      <p className="app-access-count" role="status">
        Access to <strong>{opened}</strong> of {apps.length} apps
      </p>
      <ul className="app-access">
        {apps.map((app) => {
          const rights = rightsOf(app);
          const count = rights.filter((tier) => tierIsOnInMatrix(app, tier, access)).length;
          const full = count === rights.length;
          const state = full ? 'full' : count ? 'some' : 'none';
          const groups = tierGroupsForModule(app);
          const own = (groups.find((group) => group.id === 'access')?.tiers || [])
            .filter((tier) => tier.id !== 'all')
            .sort((a, b) => orderOf(a) - orderOf(b));
          const inbox = groups.find((group) => group.id === 'process');
          const chips = (tiers, suffix) => tiers.map((tier) => (
            <RightChip
              key={tier.id}
              tier={tier}
              on={tierIsOnInMatrix(app, tier, access)}
              disabled={disabled}
              onChange={() => onToggle(app, tier)}
              ariaLabel={`${tier.label} ${suffix} for ${app.label}`}
            />
          ));
          return (
            <li key={app.id} className={`app-access__row is-${state}`}>
              <div className="app-access__app">
                <strong>{app.label}</strong>
                <span className="muted">{app.description}</span>
              </div>
              <div className="app-access__rights">
                <div className="app-access__chips" role="group" aria-label={`${app.label} rights`}>
                  {chips(own, 'access')}
                </div>
                {inbox ? (
                  <div className="app-access__inbox" role="group" aria-label={`${app.label} team inbox`}>
                    <p>
                      <strong>{inbox.label}</strong> {inbox.hint}
                    </p>
                    <div className="app-access__chips">{chips(inbox.tiers, 'inbox')}</div>
                  </div>
                ) : null}
              </div>
              <div className="app-access__state">
                <span className="app-access__badge">
                  {full ? 'Full access' : count ? `${count} of ${rights.length}` : 'No access'}
                </span>
                {sameRights(access[app.id], savedAccess[app.id]) ? null : (
                  <span className="app-access__edited">Edited</span>
                )}
                <Button
                  variant="ghost"
                  size="compact"
                  type="button"
                  disabled={disabled}
                  aria-label={`${full ? 'Clear' : 'Allow'} all access for ${app.label}`}
                  onClick={() => onToggle(app, ALL)}
                >
                  {full ? 'Clear all' : 'Allow all'}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
