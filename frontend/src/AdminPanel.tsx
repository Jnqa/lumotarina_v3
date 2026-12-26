import { useState } from 'react';
import { Link } from 'react-router-dom';
import './AdminPanel.css';
import Users from './adminPanel/Users';
import Characters from './adminPanel/Characters';
import UserCreation from './adminPanel/AlternativeAuth';

import { adminApiBase } from './adminPanel/api';

const tabs = [
  { id: 'users', label: 'Пользователи' },
  { id: 'characters', label: 'Персонажи' },
  { id: 'auth', label: 'Создать пользователя' },
] as const;

export default function AdminPanel() {
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState('');
  const [currentTab, setCurrentTab] = useState<'users' | 'characters' | 'auth'>('users');

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${adminApiBase}/admin/verify-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (data.success) {
        setIsAuthenticated(true);
      } else {
        setError(data.error || 'Неверный пароль');
      }
    } catch {
      setError('Ошибка соединения');
    }
  };

  if (!isAuthenticated) {
    return (
      <main className="admin-panel admin-login" lang="ru">
        <section className="admin-surface admin-login-box">
          <Link className="admin-home" to="/">← На главную</Link>
          <h1>Админ-панель</h1>
          <form onSubmit={handlePasswordSubmit}>
            <label htmlFor="admin-password">Пароль администратора</label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button className="admin-button admin-primary" type="submit">Войти</button>
          </form>
          {error && <p className="admin-error" role="alert">{error}</p>}
        </section>
      </main>
    );
  }

  return (
    <div className="admin-panel" lang="ru">
      <header className="admin-header">
        <div>
          <Link className="admin-home" to="/">← На главную</Link>
          <h1>Админ-панель</h1>
        </div>
        <button className="admin-button" type="button" onClick={() => setIsAuthenticated(false)}>
          Выйти
        </button>
      </header>
      <nav className="admin-tabs" aria-label="Разделы админ-панели">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="admin-tab"
            aria-current={currentTab === id ? 'true' : undefined}
            onClick={() => setCurrentTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      <main className="admin-surface admin-content">
        {currentTab === 'users' && <Users password={password} />}
        {currentTab === 'characters' && <Characters />}
        {currentTab === 'auth' && <UserCreation password={password} />}
      </main>
    </div>
  );
}
