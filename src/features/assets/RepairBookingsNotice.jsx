import { useEffect, useState } from 'react';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { formatDate, formatTime } from '../../shared/dateFormat.js';

function bookingLabel(b) {
  const time = [b.startTime, b.endTime].filter(Boolean).map(formatTime).join(' to ');
  return [formatDate(b.campDate), time, b.clientName, b.city, b.campId].filter(Boolean).join(' · ');
}

/**
 * Bookings that fall while a machine is away for repair. Nothing is cancelled:
 * staff use the list to arrange another machine.
 */
export default function RepairBookingsNotice({ assetId, returnDate = '' }) {
  const [state, setState] = useState({ bookings: [], failed: false });

  useEffect(() => {
    let cancelled = false;
    setState({ bookings: [], failed: false });
    if (!assetId || !returnDate) return undefined;
    api(`/assets/${assetId}/repair-bookings?returnDate=${encodeURIComponent(returnDate)}`)
      .then(({ data }) => {
        if (!cancelled) setState({ bookings: Array.isArray(data) ? data : [], failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ bookings: [], failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [assetId, returnDate]);

  const { bookings, failed } = state;
  if (failed) {
    return (
      <FeedbackBanner variant="warning">
        Could not check this asset’s bookings. Check them before the repair starts.
      </FeedbackBanner>
    );
  }
  if (!bookings.length) return null;
  return (
    <FeedbackBanner variant="warning">
      <strong>
        {bookings.length === 1
          ? '1 booking needs another machine'
          : `${bookings.length} bookings need another machine`}
      </strong>
      <p style={{ margin: '4px 0' }}>
        This asset is already booked on or before its return date. Nothing is cancelled: please arrange a replacement.
      </p>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {bookings.map((b) => (
          <li key={b.id}>{bookingLabel(b)}</li>
        ))}
      </ul>
    </FeedbackBanner>
  );
}
