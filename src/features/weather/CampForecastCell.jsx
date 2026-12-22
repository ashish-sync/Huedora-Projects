import { CellStatus } from '../../components/ui/DataTable.jsx';
import RainFigures from './RainFigures.jsx';
import { RISK_LABEL, RISK_TONE, isHeavyRainfall, statusText, tempRange } from './weatherDisplay.js';

/** What the cell says when there is no forecast to show. */
function emptyText(weather, forecasts) {
  if (!forecasts.configured) return 'Not set up';
  if (weather) return statusText(weather, forecasts.forecastDays).label;
  if (forecasts.loading) return 'Loading…';
  return forecasts.failed ? 'Unavailable' : 'View forecast';
}

/** A camp's forecast in a table; clicking it opens the full forecast. */
export default function CampForecastCell({ campLabel, weather, forecasts, onOpen }) {
  const summary = weather?.summary;
  const temp = tempRange(summary);
  const hasRain = Number(summary?.chanceOfRain) > 0 || isHeavyRainfall(summary?.precipMm);
  const risky = weather?.level === 'high' || weather?.level === 'moderate';
  return (
    <button
      type="button"
      className="ww-cell"
      onClick={onOpen}
      aria-haspopup="dialog"
      title="View forecast"
    >
      {summary?.icon ? <img src={summary.icon} alt="" width="28" height="28" loading="lazy" /> : null}
      <span className="ww-cell__text">
        <span className="ww-cell__main">{summary ? summary.conditionText || 'View forecast' : emptyText(weather, forecasts)}</span>
        {summary ? (
          <span className="ww-cell__sub">
            {temp}
            {temp && hasRain ? ' · ' : ''}
            {hasRain ? <RainFigures chance={summary.chanceOfRain} mm={summary.precipMm} suffix=" rain" onlyHeavy /> : null}
          </span>
        ) : null}
        {risky ? <CellStatus tone={RISK_TONE[weather.level]}>{RISK_LABEL[weather.level]}</CellStatus> : null}
      </span>
      <span className="sr-only">{`, view forecast for ${campLabel || 'this camp'}`}</span>
    </button>
  );
}
