import { useId, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import AdminDialog from './AdminDialog';

interface MagicLinkDialogProps {
  url: string;
  userName: string;
  onClose: () => void;
}

export default function MagicLinkDialog({ url, userName, onClose }: MagicLinkDialogProps) {
  const inputId = useId();
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  }

  return (
    <AdminDialog title="MagicLink" onClose={onClose}>
      <p className="admin-link-user">{userName}</p>
      <QRCodeSVG
        className="admin-qr"
        value={url}
        size={252}
        marginSize={4}
        level="M"
        bgColor="#faf6ed"
        fgColor="#14242a"
        title="QR-код для входа"
      />
      <label className="admin-field-label" htmlFor={inputId}>Ссылка для входа</label>
      <div className="admin-copy-row">
        <input id={inputId} type="text" readOnly value={url} onFocus={event => event.currentTarget.select()} />
        <button className="admin-button admin-primary" type="button" onClick={() => void copyLink()}>
          Копировать
        </button>
      </div>
      <p className="admin-copy-status" role="status">
        {copyStatus === 'copied' && 'Ссылка скопирована'}
        {copyStatus === 'failed' && 'Копирование недоступно. Выделите ссылку и скопируйте её вручную.'}
      </p>
    </AdminDialog>
  );
}
