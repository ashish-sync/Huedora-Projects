import { useEffect, useState } from 'react';
import { TIME_ZONE } from '../../shared/dateFormat.js';
import LocalWeather from '../weather/LocalWeather.jsx';
import './homeGreeting.css';

const HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DAY = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, weekday: 'long' });
const DATE = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, day: 'numeric', month: 'long' });

const SUNRISE = 6;
const SUNSET = 18.5;

/** The words, the colour of the sky, and how far the sun or moon has travelled (0 = rising, 1 = setting). */
export function greetingFor(now) {
  const [h, m] = HOUR.format(now).split(':').map(Number);
  const hour = h + m / 60;
  const isDay = hour >= SUNRISE && hour < SUNSET;
  const travelled = isDay
    ? (hour - SUNRISE) / (SUNSET - SUNRISE)
    : ((hour - SUNSET + 24) % 24) / (24 - SUNSET + SUNRISE);
  let words = 'Good evening';
  if (hour >= 5 && hour < 12) words = 'Good morning';
  else if (hour >= 12 && hour < 17) words = 'Good afternoon';
  let sky = 'night';
  if (hour >= 5 && hour < 10) sky = 'morning';
  else if (hour >= 10 && hour < 16) sky = 'day';
  else if (hour >= 16 && hour < 19) sky = 'evening';
  return { words, sky, isDay, travelled };
}

/** Top of the home page: a greeting under the sky as it is now, with the local weather in it. */
export default function HomeGreeting({ name = '' }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { words, sky, isDay, travelled } = greetingFor(now);
  return (
    <div className={`home-sky home-sky--${sky}`}>
      <div className="home-sky__words">
        <h2>{name ? `${words}, ${name}` : words}</h2>
        <p>{`${DAY.format(now)}, ${DATE.format(now)}`}</p>
      </div>
      <span
        className={`home-sky__orb home-sky__orb--${isDay ? 'sun' : 'moon'}`}
        style={{ '--height': Math.sin(Math.PI * travelled) }}
        aria-hidden="true"
      />
      <LocalWeather />
    </div>
  );
}
