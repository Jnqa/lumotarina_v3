import { useEffect, useState } from 'react';
import { adminApiBase } from './api';
import AdminDialog from './AdminDialog';
import MagicLinkDialog from './MagicLinkDialog';

interface User {
  tg_id: string;
  displayName?: string;
  color?: string;
  profilePicture?: string;
  username?: string;
}

export default function Users({ password }: { password: string }) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [magicLinks, setMagicLinks] = useState<Record<string, string>>({});
  const [generatingLink, setGeneratingLink] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedLink, setSelectedLink] = useState<{
    url: string;
    user: User;
    trigger: HTMLButtonElement;
  } | null>(null);

  useEffect(() => {
    const request = new AbortController();
    async function fetchUsers() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(
          `${adminApiBase}/admin/users?password=${encodeURIComponent(password)}`,
          { signal: request.signal },
        );
        const data = await res.json();
        if (request.signal.aborted) return;
        if (data.success) {
          setUsers(data.users);
        } else {
          setError(data.error || 'Не удалось загрузить пользователей');
        }
      } catch {
        if (!request.signal.aborted) setError('Ошибка соединения');
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }

    void fetchUsers();
    return () => request.abort();
  }, [password]);

  const openMagicLink = async (user: User, trigger: HTMLButtonElement) => {
    const tg_id = user.tg_id;
    const existingLink = magicLinks[tg_id];
    if (existingLink) {
      setSelectedLink({ url: existingLink, user, trigger });
      return;
    }

    setGeneratingLink(tg_id);
    try {
      const res = await fetch(`${adminApiBase}/admin/generate-magic-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tg_id, password }),
      });
      const data = await res.json();
      if (data.success) {
        const url = `${window.location.origin}/auth/magic-link?token=${data.token}`;
        setMagicLinks(prev => ({ ...prev, [tg_id]: url }));
        setSelectedLink({ url, user, trigger });
      } else {
        alert(data.error || 'Не удалось создать MagicLink');
      }
    } catch {
      alert('Ошибка соединения');
    } finally {
      setGeneratingLink(null);
    }
  };

  return (
    <section aria-labelledby="admin-users-title">
      <h2 id="admin-users-title">Пользователи</h2>
      {loading ? (
        <p className="admin-muted" role="status">Загрузка пользователей…</p>
      ) : error ? (
        <p className="admin-error" role="alert">{error}</p>
      ) : users.length === 0 ? (
        <p className="admin-muted">Пользователи не найдены.</p>
      ) : (
        <ul className="admin-user-list" role="list">
          {users.map(user => {
            const name = user.displayName || 'Без имени';
            return (
              <li className="admin-user-row" key={user.tg_id}>
                {user.profilePicture ? (
                  <button
                    className="admin-avatar-button"
                    type="button"
                    onClick={() => setSelectedUser(user)}
                    aria-label={`Данные пользователя ${name}`}
                    aria-haspopup="dialog"
                  >
                    <img
                      className="admin-avatar"
                      src={user.profilePicture}
                      alt=""
                      onError={event => {
                        if (event.currentTarget.getAttribute('src') !== '/profile_picture.jpg') {
                          event.currentTarget.src = '/profile_picture.jpg';
                        }
                      }}
                    />
                  </button>
                ) : (
                  <span className="admin-avatar admin-avatar-placeholder" aria-hidden="true">—</span>
                )}
                <span className="admin-user-name">
                  {user.color && (
                    <span className="admin-color-swatch" style={{ backgroundColor: user.color }} aria-hidden="true" />
                  )}
                  {name}
                </span>
                <button
                  className="admin-button admin-magic-button"
                  type="button"
                  onClick={event => void openMagicLink(user, event.currentTarget)}
                  disabled={generatingLink === user.tg_id}
                  aria-label={`MagicLink для ${name}`}
                  aria-haspopup="dialog"
                  aria-busy={generatingLink === user.tg_id}
                >
                  {generatingLink === user.tg_id ? 'Загрузка…' : 'MagicLink'}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedUser && (
        <AdminDialog title="Данные пользователя" onClose={() => setSelectedUser(null)}>
          <dl className="admin-user-details">
            <dt>Telegram ID</dt>
            <dd>{selectedUser.tg_id}</dd>
            <dt>Имя</dt>
            <dd>{selectedUser.displayName || '—'}</dd>
            <dt>Имя пользователя</dt>
            <dd>{selectedUser.username || '—'}</dd>
            <dt>Цвет</dt>
            <dd className="admin-color-value">
              {selectedUser.color && (
                <span className="admin-color-swatch" style={{ backgroundColor: selectedUser.color }} aria-hidden="true" />
              )}
              {selectedUser.color || '—'}
            </dd>
          </dl>
        </AdminDialog>
      )}
      {selectedLink && (
        <MagicLinkDialog
          key={selectedLink.url}
          url={selectedLink.url}
          userName={selectedLink.user.displayName || selectedLink.user.tg_id}
          onClose={() => {
            setSelectedLink(null);
            requestAnimationFrame(() => selectedLink.trigger.focus());
          }}
        />
      )}
    </section>
  );
}
