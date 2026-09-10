<div align="center">

<img src="frontend/public/lumo_logo.png" alt="Люмотарина" width="180" />

# Люмотарина

### Цифровой мир для DND-игры, историй и совместных приключений

<p>
  <strong>Читалка.</strong> <strong>Лор.</strong> <strong>Персонажи.</strong>
  <strong>Карты.</strong> <strong>Комната мастера.</strong>
</p>

![Статус проекта: в разработке](https://img.shields.io/badge/status-в%20разработке-d99b4a?style=for-the-badge)
![Frontend: React + TypeScript](https://img.shields.io/badge/frontend-React%20%2B%20TypeScript-61dafb?style=for-the-badge&logo=react&logoColor=white)
![Backend: Node.js](https://img.shields.io/badge/backend-Node.js-3c873a?style=for-the-badge&logo=node.js&logoColor=white)

</div>

<p align="center">
  <img src="frontend/public/home_content/home_clicker.jpg" alt="Старый фоновый экран как наследие" width="100%" />
</p>

> **Люмотарина** — это приложение для DND-игры и одновременно интерактивная читалка с историями, персонажами и лором мира. Здесь сюжет можно читать, исследовать и постепенно превращать в собственное приключение.

## Что внутри

| Возможность | Что она дает |
| --- | --- |
| **Читалка историй и лора** | Сюжетные материалы, предметы, персонажи и связанные элементы мира в одном месте. |
| **Интерактивная карта** | Карта мира на Deep Zoom-тайлах: можно плавно перемещаться и рассматривать большие изображения без потери детализации. |
| **Создание персонажа** | Глубокая система выбора расы, класса, особенностей и игровых параметров. |
| **Прокачка персонажа** | Персонаж меняется вместе с историей: достижения, развитие и новые возможности. |
| **Комната мастера** | Рабочее пространство для подготовки и ведения игры, управления материалами и участниками. |
| **Админ-панель** | Редактирование контента, работа с пользователями и служебными настройками проекта. |

## Немного посмотреть

<table>
  <tr>
    <td width="50%"><img src="frontend/public/lore/Lumotarina.jpg" alt="Карта мира" /></td>
    <td width="50%"><img src="frontend/public/lore/Saur.png" alt="Иллюстрация мира" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Карта мира и исследование лора</sub></td>
    <td align="center"><sub>Истории и визуальные материалы</sub></td>
  </tr>
</table>

Изображения в этом разделе взяты из текущего набора материалов проекта и показывают его визуальное направление. Скриншоты отдельных экранов будут добавляться по мере стабилизации интерфейсов.

## Технические особенности

- **Frontend:** React 19, TypeScript, Vite, React Router.
- **Карты:** OpenSeadragon и Deep Zoom Image (`.dzi`) с тайловой загрузкой больших карт.
- **Backend:** Node.js, Express, Firebase Admin SDK.
- **Авторизация:** Telegram, magic link и логин/пароль; сессия хранится в `httpOnly` JWT-cookie.
- **Хранилище:** Firebase и S3-совместимое object storage для wiki, изображений и медиа.
- **Инфраструктура:** Docker Compose, Nginx и HTTPS-сертификаты для production-развертывания.

## Запуск локально

Лучше через [докер](DEPLOYMENT.md), но если не докер, то..

### Требования

- Node.js 14+ и npm 6+.
- Firebase-проект с настроенным Realtime Database.
- Telegram-бот, если нужен вход через Telegram.
- S3-совместимое хранилище, если используются удаленные медиа и wiki.

### Установка

```bash
# Backend
cd backend
npm install

# В отдельном терминале, из корня проекта:
cd frontend
npm install
```

Создайте файл `backend/.env` и заполните переменные из раздела ниже. После этого запустите два процесса:

```bash
# Терминал 1
npm start --prefix backend

# Терминал 2
npm run dev --prefix frontend
```

После запуска откройте `http://localhost:5173`. Backend по умолчанию слушает порт `3111`.

## Переменные окружения

Все секреты должны храниться только в `backend/.env` и не должны попадать в Git.

| Переменная | Назначение |
| --- | --- |
| `FIREBASE_PROJECT_ID` | ID Firebase-проекта. |
| `FIREBASE_PRIVATE_KEY` | Приватный ключ сервисного аккаунта Firebase. В `.env` переносы строк обычно записываются как `\\n`. |
| `FIREBASE_PRIVATE_KEY_ID` | ID приватного ключа Firebase. |
| `FIREBASE_CLIENT_ID` | Client ID сервисного аккаунта Firebase. |
| `FIREBASE_CLIENT_EMAIL` | Email сервисного аккаунта Firebase. |
| `FIREBASE_DATABASE_URL` | URL Firebase Realtime Database. |
| `TELEGRAM_BOT_TOKEN` | Токен Telegram-бота для авторизации и интеграции. |
| `CORS_ORIGIN` | Разрешенные origin фронтенда; для нескольких адресов используйте формат, принятый backend-конфигурацией. |
| `MASTERS` | Список пользователей, которым доступна роль мастера. |
| `ADMINS` | Список пользователей с административными правами. |
| `ADMIN_PANEL_PASSWORD` | Пароль доступа к административным операциям. |
| `JWT_SECRET` | Секрет подписи JWT-сессий. В production используйте длинное случайное значение. |
| `NODE_ENV` | Режим запуска: `development` или `production`. |
| `EDITOR_USERS` | Список пользователей, которым разрешено редактирование лора. |
| `S3_ACCESS_KEY` | Access key S3-совместимого хранилища. |
| `S3_SECRET_KEY` | Secret key S3-совместимого хранилища. |
| `S3_ENDPOINT` | Endpoint S3-сервиса. |
| `S3_PORT` | Порт S3-сервиса. |
| `S3_REGION` | Регион S3-сервиса. |
| `S3_BUCKET` | Имя bucket для файлов проекта. |

Минимальный пример для локального старта:

```env
NODE_ENV=development
JWT_SECRET=replace-with-a-long-random-secret
ADMIN_PANEL_PASSWORD=replace-with-a-local-password
CORS_ORIGIN=http://localhost:5173

FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY_ID=your-private-key-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
FIREBASE_CLIENT_ID=your-client-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@example.iam.gserviceaccount.com
FIREBASE_DATABASE_URL=https://your-project.firebasedatabase.app

TELEGRAM_BOT_TOKEN=your-telegram-bot-token
MASTERS=
ADMINS=
EDITOR_USERS=

S3_ACCESS_KEY=your-access-key
S3_SECRET_KEY=your-secret-key
S3_ENDPOINT=https://your-s3-endpoint.example
S3_PORT=443
S3_REGION=eu-1
S3_BUCKET=your-bucket
```

Для подробностей по авторизации, cookie-сессиям и production-настройке смотрите [QUICKSTART.md](QUICKSTART.md), [AUTH_README.md](AUTH_README.md) и [DEPLOYMENT.md](DEPLOYMENT.md).

А вообще для чего вам всё это разворачивать, если глянуть как это реализовано можно [тут](https://dnd.lumotarina.ru/)

## Документация

- [Быстрый старт](QUICKSTART.md)
- [Полное описание авторизации](AUTH_README.md)
- [История обновления авторизации](AUTH_UPDATE.md)
- [Примеры auth API](AUTH_EXAMPLES.md)
- [Развертывание и production](DEPLOYMENT.md)
- [Развертывание с Docker](README_DEPLOY.md)
- [Исправление и настройка сертификатов](README_CERTFIX.md)
- [Разметка читалки](EREADER_MARKUP.md)
- [Формат rewind-сценариев](REWIND_FORMAT.md)
- [Сводка реализации](IMPLEMENTATION_SUMMARY.md)
- [Чеклист проекта](CHECKLIST.md)
- [Документация frontend](frontend/README.md)

## Статус проекта

Проект находится в активной разработке. Архитектура, интерфейсы и игровые механики продолжают меняться, поэтому часть функций может быть экспериментальной или требовать дополнительной настройки окружения.

Разработка ведется открыто: в процессе используются современные инструменты программирования, включая нейросеть в роли помощника для проектирования, написания, анализа и документирования кода. Все решения проходят проверку и адаптацию под реальные задачи проекта.

Основной сайт проекта __localhost:5173__ (шутка)

## Лицензия и использование

На текущем этапе проект развивается как авторская игровая вселенная и техническая площадка для ее создания. Условия использования исходного кода, текстов и медиа будут оформлены отдельно.

<div align="center">

**Люмотарина только начинается.**

P.S. Иногда поражаюсь фантазии нейронки, но, с вашего позволения, оставлю всё как есть.
</div>