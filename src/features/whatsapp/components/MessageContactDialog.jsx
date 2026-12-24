import { useEffect, useState } from 'react';
import { useAuth } from '../../../shared/auth.jsx';
import { whatsappApi } from '../whatsappApi.js';
import { WA_PERMS } from '../whatsappUtils.js';
import ComposeMessageDialog from './ComposeMessageDialog.jsx';
import '../whatsapp.css';

/** The WhatsApp Centre message box, opened for one person from another screen. */
export default function MessageContactDialog({ recipient, onClose, onSent }) {
  const { can } = useAuth();
  const [templates, setTemplates] = useState([]);
  useEffect(() => {
    // Without the list the box says that no template can be sent.
    whatsappApi.templates().then((r) => setTemplates(r.data || [])).catch(() => {});
  }, []);
  return (
    <ComposeMessageDialog
      open
      onClose={onClose}
      onSent={onSent}
      templates={templates}
      canSendExternal={can(WA_PERMS.SEND_EXTERNAL)}
      initialRecipient={recipient}
    />
  );
}
