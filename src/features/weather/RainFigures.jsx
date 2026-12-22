import { isHeavyRainfall, isRainLikely } from './weatherDisplay.js';

/** Chance of rain and rainfall, each in red when it passes its limit. */
export default function RainFigures({ chance, mm, suffix = '', onlyHeavy = false }) {
  const heavy = isHeavyRainfall(mm);
  const showMm = onlyHeavy ? heavy : Number(mm) > 0;
  return (
    <>
      <span className={`ww-rain${isRainLikely(chance) ? ' ww-alert' : ''}`}>{`${chance ?? '-'}%${suffix}`}</span>
      {showMm ? (
        <>
          {', '}
          <span className={`ww-rain${heavy ? ' ww-alert' : ''}`}>{`${mm} mm/h`}</span>
        </>
      ) : null}
    </>
  );
}
