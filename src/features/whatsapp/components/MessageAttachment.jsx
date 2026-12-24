import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, MapPin, Mic, Video } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import { whatsappApi } from '../whatsappApi.js';

const KINDS = {
  image: { label: 'Photo', open: 'View photo', Icon: ImageIcon },
  sticker: { label: 'Sticker', open: 'View sticker', Icon: ImageIcon },
  audio: { label: 'Voice note', open: 'Play', Icon: Mic },
  video: { label: 'Video', open: 'Play', Icon: Video },
  document: { label: 'File', open: 'Open file', Icon: FileText },
};

/** A photo or file Tylo One sent, or a received photo, voice note, file or place. Files load only when asked for, because each view is recorded. */
export default function MessageAttachment({ message }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const { media, location } = message.inbound || {};
  if (location && Number.isFinite(location.latitude) && Number.isFinite(location.longitude)) {
    return (
      <a className="wa-attachment" href={`https://www.google.com/maps?q=${location.latitude},${location.longitude}`} target="_blank" rel="noopener noreferrer">
        <MapPin size={16} aria-hidden="true" /> Open location in Maps
      </a>
    );
  }
  const { label, open, Icon } = KINDS[message.type] || KINDS.document;
  if (message.file) {
    return <div className="wa-attachment"><Icon size={16} aria-hidden="true" /><span className="wa-ellipsis">{message.file.name}</span></div>;
  }
  if (!media?.id) return null;

  async function load() {
    setLoading(true);
    setError('');
    try {
      const blob = await whatsappApi.media(message.id);
      setFile({ url: URL.createObjectURL(blob), type: blob.type });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  if (file?.type.startsWith('image/')) return <img className="wa-media" src={file.url} alt={media.caption || label} />;
  if (file?.type.startsWith('audio/')) return <audio className="wa-media" src={file.url} controls aria-label={label} />;
  if (file?.type.startsWith('video/')) return <video className="wa-media" src={file.url} controls aria-label={label} />;
  return (
    <div className="wa-attachment">
      <Icon size={16} aria-hidden="true" />
      <span className="wa-ellipsis">{media.filename || label}</span>
      {file
        ? <a href={file.url} download={media.filename || 'whatsapp-file'}>Download</a>
        : <Button size="compact" variant="secondary" onClick={load} loading={loading} loadingText="Opening…">{open}</Button>}
      {error && <small className="wa-error" role="alert">{error}</small>}
    </div>
  );
}
