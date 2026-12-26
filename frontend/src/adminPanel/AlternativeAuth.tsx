import { useState, type FormEvent } from 'react';
import { adminApiBase } from './api';

interface UserCreationProps {
  password: string;
}

export default function UserCreation({ password }: UserCreationProps) {
  const [formData, setFormData] = useState({
    telegramId: '1000',
    displayName: '',
    color: '#0f9a8f',
    sex: 'Female',
    profilePictureIndex: '00',
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formData.telegramId || !formData.displayName) {
      setError('Заполните все обязательные поля');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      const newUser = {
        tg_id: formData.telegramId,
        telegramId: formData.telegramId,
        displayName: formData.displayName,
        firstName: formData.displayName,
        lastName: '',
        color: formData.color,
        sex: formData.sex,
        profilePicture: `/profile_pictures/profile_picture_${formData.profilePictureIndex}.jpg`,
        username: formData.telegramId,
      };

      const res = await fetch(`${adminApiBase}/admin/create-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password,
          user: newUser
        })
      });

      const data = await res.json();

      if (data.success) {
        setMessage(`✓ Пользователь ${formData.displayName} создан!`);
        setFormData({
          telegramId: String(parseInt(formData.telegramId) + 1),
          displayName: '',
          color: '#0f9a8f',
          sex: 'Female',
          profilePictureIndex: '00',
        });
      } else {
        setError(data.error || 'Ошибка создания пользователя');
      }
    } catch {
      setError('Ошибка соединения');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-create-form" onSubmit={handleCreate}>
      <h2>Создание пользователя</h2>
      
      <div className="admin-field">
        <label htmlFor="admin-create-id">Telegram ID</label>
        <input
          id="admin-create-id"
          type="text"
          inputMode="numeric"
          aria-required="true"
          value={formData.telegramId}
          onChange={(e) => handleChange('telegramId', e.target.value)}
        />
      </div>

      <div className="admin-field">
        <label htmlFor="admin-create-name">Имя</label>
        <input
          id="admin-create-name"
          type="text"
          aria-required="true"
          value={formData.displayName}
          onChange={(e) => handleChange('displayName', e.target.value)}
        />
      </div>

      <div className="admin-field">
        <label htmlFor="admin-create-color">Цвет</label>
        <div className="admin-color-value">
          <input
            id="admin-create-color"
            type="color"
            value={formData.color}
            onChange={(e) => handleChange('color', e.target.value)}
          />
          <span>{formData.color}</span>
        </div>
      </div>

      <div className="admin-field">
        <label htmlFor="admin-create-sex">Пол</label>
        <select
          id="admin-create-sex"
          value={formData.sex}
          onChange={(e) => handleChange('sex', e.target.value)}
        >
          <option value="Female">Женский</option>
          <option value="Male">Мужской</option>
        </select>
      </div>

      <div className="admin-field">
        <label htmlFor="admin-create-avatar">Аватар</label>
        <select
          id="admin-create-avatar"
          value={formData.profilePictureIndex}
          onChange={(e) => handleChange('profilePictureIndex', e.target.value)}
        >
          <option value="00">profile_picture_00.jpg</option>
          <option value="01">profile_picture_01.jpg</option>
          <option value="02">profile_picture_02.jpg</option>
          <option value="03">profile_picture_03.jpg</option>
          <option value="04">profile_picture_04.jpg</option>
          <option value="05">profile_picture_05.jpg</option>
        </select>
      </div>

      {error && <p className="admin-error" role="alert">{error}</p>}
      {message && <p className="admin-success" role="status">{message}</p>}

      <button
        className="admin-button admin-primary"
        type="submit"
        disabled={loading}
      >
        {loading ? 'Создание…' : 'Создать пользователя'}
      </button>
    </form>
  );
}
