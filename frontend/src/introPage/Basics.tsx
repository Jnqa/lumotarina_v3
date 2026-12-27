import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ClassPreview from '../modules/ClassPreview';
import './Basics.css';

function AttributeExample() {
  const [opened, setOpened] = useState(false);
  return (
    <details onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
      <summary>Подробнее об атрибутах</summary>
      {opened && (
        <>
        <div className="spoiler-content">
          <p>Рассмотрим на примере класса <strong>Бармен</strong>:</p>
          <p>Бармен — социальный персонаж. Он выживает не за счёт силы или техники, а за счёт людей, слухов и вовремя сказанных слов.</p>
          <p>(схема ниже кликабельна)</p>
          <ClassPreview classId="bartender" />
          <p>🛡 5 · 💚 10</p>
          <div className="example">
          <p><strong>Про Телосложение и защиту:</strong></p>
            <p>Очки 💚 Телосложения дают больше здоровья</p>
            <p>Очки 🤸 Ловкости дают больше 🛡 защиты</p>
            <p>Под 🛡 защитой подразумевается способность избежать урона от внешнего события</p>
          </div>
          <p>
            Как работают проверки на примере бармена:</p>
            <ul className="left-align-list">
              <li>Убедить клиента → 🗣 Харизма (CHA)</li>
              <li>Заметить подозрительное → 👀 Восприятие (PER)</li>
              <li>Выдержать угрозу → 🧘 Сила воли (WIL)</li>
              <li>Вскрыть дверь → 🤸 Ловкость (DEX) + 🗝️ Взлом (LPI)</li>
              <li>Убежать или драться → 💪 Сила (STR) + 🤾 Атлетика (ATL) (и тут бармену плохо)</li>
            </ul>
        </div>
        </>
      )}
    </details>
  );
}

const chapters = [
  {
    title: 'Добро пожаловать на остров чарующих историй',
    art: '/intro/shore.webp',
    body: <>
      <p>
          <strong>Люмотарина</strong> — теперь это dnd-like игра.
        </p>
        <p>
          В данном разделе кратко приведено описание основных элементов игры.
        </p>
    </>,
  },
  {
    title: 'Персонаж',
    art: '/intro/hero.webp',
    body: <>
      <div>
        <p>Как и в любой dnd-like системе,  у каждого игрока есть свой персонаж.</p>
        Персонаж формируется через:</div>
        <ul className="left-align-list">
          <li> выбор истории (кто ты и откуда)</li>
          <li> выбор класса (что ты умеешь и зачем)</li>
        </ul>
        <div>
          <p>Класс задаёт стиль игры, доступные способности и стартовые параметры.</p></div>
    </>,
  },
  {
    title: 'История',
    art: '/home/32.webp',
    body: <>
      <div>
        <p>При создании персонажа игрок выбирает город и краткую предысторию персонажа, это влияет на дополнительные атрибуты и подсвечивает подходящий класс персонажа, а также может дать доступ к особым классам, так что выбирайте историю как вам ближе.</p></div>
        <div className="example"> В <strong>Белом Кроне</strong> есть <strong>академия Мирайна</strong> и игрок может выбрать путь ученика академии и получить больше инженерных способностей.</div>
      <details className="info-spoiler">
        <summary>Ноктарина или Люмотарина? </summary>
        <div className="spoiler-content">
          <div className="example">
            <p>Изначальная задумка игры была в серьёзном мире Люмотарины, где минимум фэнтэзи и нельзя устроить хаос. Но эта задумка показалась скучной, поэтому Люмотарина является лишь стартовой точкой для серьёзных персонажей с технологиями. Но весь замес происходит в Ноктарине.</p>
            <p>Начиная с Люмотарины от тебя не требуется изучение лора другого мира. Простое начало.</p>
            <p>Начиная с Ноктарины от тебя тоже ничего не требуется, просто кайфуй от игры, выбери или придумай город, сочини историю.</p>
          </div>
          <div className="dev-note">
            <p>При создании персонажа ты столкнёшься с выбором между нестандартными классами, это наследие от оригинальной системы. Когда-нибудь оно будет переработано и будут введены классы учитывая пожелание игроков.</p>
          </div>
        </div>
      </details>
    </>,
  },
  {
    title: 'Атрибуты',
    art: '/intro/stars.webp',
    body: <>
      <ul className="list-grid">
          <li>Сила</li>
          <li>Ловкость</li>
          <li>Телосложение</li>
          <li>Интеллект</li>
          <li>Восприятие</li>
          <li>Харизма</li>
          <li>Сила воли</li>

        </ul>

      <p>
        Повышая уровень персонажа, игрок распределяет новые очки между атрибутами.
      </p>
       {/* Стильный спойлер */}
      <AttributeExample />
    </>,
  },
  {
    title: 'Навыки',
    art: '/home/27.webp',
    body: <>
      <p>
          Навыки показывают, что ты умеешь делать на практике: взлом,
          скрытность, медицина, инженерия, атлетика, история и другие.
        </p>
        <p>
          Навыки усиливают действия, но не заменяют атрибуты.
        </p>
                      Если навыка нет или он в минусе, действие становится:
            <ul className="left-align-list">
              <li>ограниченным</li>
              <li>рискованным</li>
              <li>зависимым от обстоятельств</li>
            </ul>
      {/* Стильный спойлер */}
      <details className="info-spoiler">
        <summary>Почему нет Мудрости </summary>
        <div className="spoiler-content">
          <div className="example">
            <p>В классических системах мудрость смешивает всё сразу, поэтому у нас её функции разделены:</p>
            <ul className="left-align-list">
              <li>Восприятие — заметить, почувствовать, уловить</li>
              <li>Сила воли — выдержать, не сломаться, сохранить контроль</li>
              <li>Интеллект — понять и сделать выводы</li>
            </ul>
            <p>Отдельная “мудрость” ничего нового не даёт и только путает.</p>
            <p>В заклинаниях она не играет никакой роли.</p>
          </div>
        </div>
      </details>
    </>,
  },
  {
    title: 'Очки и рост персонажа',
    art: '/home/26.webp',
    body: <>
      <ul className="left-align-list">
          <li>значения прокачиваются до 100</li>
          <li>каждые 10 очков дают +1 к проверкам</li>
          <li>∟ кроме 💚Телосложения (CON) → 1:1 </li>
        </ul>

        <div className="example">
          <p>💪 Сила 20 → +2 к проверкам силы</p>
          <p>💚 Телосложение <strong>20</strong> → <strong>+20hp</strong> к здоровью</p>
        </div>

        <p>
          При повышении уровня персонаж получает 10 очков,
          которые игрок распределяет сам.
        </p>
    </>,
  },
  {
    title: 'Проверки действий',
    art: '/intro/dice.webp',
    body: <>
      <p>
          Любое рискованное действие  проверяется по правилу:
        </p>

        <p className="formula">
          Один атрибут + один навык
        </p>

        <ul className="left-align-list">
          <li>вскрыть замок → Ловкость + Взлом</li>
          <li>заметить опасность → Восприятие</li>
          <li>выдержать страх → Сила воли</li>
          <li>убедить человека → Харизма</li>
        </ul>

        <p>
          Если подходящего навыка нет,  используется только атрибут.
        </p>
    </>,
  },
  {
    title: 'Отрицательные значения',
    art: '/home/31.webp',
    body: <>
      <p>
          Отрицательное значение — это ограничение, а не штраф.
        </p>
        <ul className="left-align-list">
          <li>персонаж не может выполнять сложные действия</li>
          <li>или делает это с риском, помощью или последствиями</li>
        </ul>
    </>,
  },
  {
    title: 'Способности классов',
    art: '/home/25.webp',
    body: <>
      <p>
          У каждого класса есть уникальные способности.
          Некоторые требуют определённого уровня навыков.
        </p>

        <p>
          В начале игры игрок сам выбирает 2 навыка.
        </p>
        <p>
          С новыми уровнями игроки получают очки нужные для изучения новых навыков.
        </p>
    </>,
  },
  {
    title: 'Трюки',
    art: '/intro/tricks.webp',
    body: <>
      <p>Можно использовать сколько угодно раз.</p>
        <ul className="left-align-list">
          <li>громила запугивает</li>
          <li>ученик Академии Мирайна отправляет дрона на разведку</li>
        </ul>
    </>,
  },
  {
    title: 'Силовые приёмы',
    art: '/home/29.webp',
    body: <>
      <p>
          Используются ограниченное число раз до короткого отдыха
          (бар, передышка, сюжетная пауза).
        </p>
        <ul className="left-align-list">
          <li>бармен делает переброс или отменяет действие цели</li>
          <li>журналист заставляет поверить в ложь</li>
          <li>механик чинит устройство или наносит мощный удар</li>
        </ul>
    </>,
  },
  {
    title: 'Сверхприёмы',
    art: '/intro/ultimates.webp',
    body: <>
      <p>
        Самые мощные способности.
        Обычно один раз до длительного отдыха.
      </p>
      <ul className="left-align-list">
        <li>медик может возродить персонажа</li>
        <li>журналист получает критически важную информацию</li>
        <li>персонаж внушает противнику крайне плохую идею</li>
      </ul>
    </>,
  },
  {
    title: 'Пассивки и черты',
    art: '/intro/passives.webp',
    body: <>
      <p>
        Постоянные способности, действующие всегда.
      </p>
      <ul className="left-align-list">
        <li>страж игнорирует первый урон</li>
        <li>карманник становится менее заметным</li>
        <li>бармен увеличивает число сверхприёмов</li>
        <li>медик отказывается умирать</li>
      </ul>
    </>,
  },
  {
    title: 'Всё может поменяться',
    art: '/intro/alkion.webp',
    body: <>
      <p>
          Баланс мира будет меняться со временем.
        </p>
        <p>
          Любые пожелания игроков будут учтены и могут быть реализованы в будущем.
        </p>
        <p>
          Я создал мир, но вы его оживляете. И я хочу, чтобы он был интересным и кайфовым для вас.
        </p>
    </>,
  },
  {
    title: 'Что дальше?',
    art: '/home/map.webp',
    body: <>
      <p>
          Посмотри карту и иди создавать персонажа.
        </p>
        <p>
          Лор несколько дней изучать не требуется, его расскажет мастер.
        </p>
    </>,
  },
];

export default function BasicsPage({ onClasses }: { onClasses: () => void }) {
  const reader = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);

  function jump(index: number) {
    menu.current?.close();
    const section = reader.current?.children[index] as HTMLElement | undefined;
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }

  function track() {
    const el = reader.current!;
    const middle = el.scrollTop + el.clientHeight / 2;
    const index = Array.from(el.children).findIndex(child => {
      const page = child as HTMLElement;
      return page.offsetTop + page.offsetHeight > middle;
    });
    if (index >= 0) setCurrent(index);
  }

  return (
    <main className="guide">
      <div className="guide-bar">
        <Link to="/" aria-label="На главную">←</Link>
        <button onClick={() => menu.current?.showModal()}>Введение</button>
        <button aria-label="Оглавление" onClick={() => menu.current?.showModal()}>☰</button>
      </div>
      <div className="guide-progress" aria-hidden="true">
        {chapters.map(({ title }, i) => <i key={title} data-active={i === current} />)}
      </div>
      <div className="guide-pages" ref={reader} onScroll={track} tabIndex={0} aria-label="Основы игры">
        {chapters.map(({ title, art, body }, i) => (
          <section key={title} tabIndex={-1} aria-label={title}>
            <img src={art} alt="" loading={i ? 'lazy' : 'eager'} />
            <div className="guide-copy">
              <h2>{title}</h2>
              {body}
              {i === chapters.length - 1
                ? <Link className="guide-cta" to="/lore/map">Открыть карту мира →</Link>
                : <button className={i ? 'guide-next' : 'guide-cta'} onClick={() => jump(i + 1)}
                    aria-label={i ? 'Далее — ' + chapters[i + 1].title : undefined}>
                    {i ? '⌃' : 'Начать чтение ↓'}
                  </button>}
            </div>
          </section>
        ))}
      </div>
      <dialog ref={menu} aria-label="Оглавление">
        <button onClick={() => menu.current?.close()}>Оглавление ×</button>
        {chapters.map(({ title }, i) => (
          <button key={title} aria-current={current === i ? 'step' : undefined}
            onClick={() => jump(i)}>{i + 1}. {title}</button>
        ))}
        <button onClick={onClasses}>Классы →</button>
      </dialog>
    </main>
  );
}
