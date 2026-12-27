import { Link } from 'react-router-dom';
import { formatDate } from '../../../shared/dateFormat.js';

/** On a camp still to come: this doctor's latest feedback had 1 or 2 stars. */
export function LowRatingNotice({ last }) {
  return (
    <span>
      <strong>Take extra care: this doctor’s last camp got a low rating.</strong>{' '}
      {last.what}. Choose the HCW with care, and call the doctor before the camp.{' '}
      <Link className="camp-low-rating__link" to={`/camp-one/manage/${last.feedbackId}/edit`}>Open camp {last.campId} ({formatDate(last.campDate)})</Link>
    </span>
  );
}
