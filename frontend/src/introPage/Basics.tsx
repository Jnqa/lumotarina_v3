import { useEffect } from "react";
import "./Basics.css";
import ClassPreview from '../modules/ClassPreview';

export default function BasicsPage () {

  useEffect(() => {
    // Этот код выполнится только после того, как кнопка появится на экране
    const backToTopBtn = document.getElementById('scrollToTop');

    if (!backToTopBtn) return; // Проверка, чтобы не было ошибки 'null'

    const handleScroll = () => {
      if (window.scrollY > 300) {
        backToTopBtn.classList.add('show');
      } else {
        backToTopBtn.classList.remove('show');
      }
    };

    const handleScrollClick = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Вешаем события
    window.addEventListener('scroll', handleScroll);
    backToTopBtn.addEventListener('click', handleScrollClick);

    // Удаляем события при закрытии страницы, чтобы не тормозило
    return () => {
      window.removeEventListener('scroll', handleScroll);
      backToTopBtn.removeEventListener('click', handleScrollClick);
    };
  }, []); // Пустые скобки означают "запустить один раз при загрузке"


  return (
    <>
      <div className="bg-intro">
      <div className="intro-header"> 🦉 </div>
      <div className="intro-description">
        <h4>Добро пожаловать на остров чарующих историй</h4>

        <p>
          <strong>Люмотарина</strong> — теперь это dnd-like игра.
        </p>
        <p>
          В данном разделе кратко приведено описание основных элементов игры.
        </p>
      </div>
      
      <div className="card-caption">👤 Персонаж</div>
      <div className="card-content"><div>
        <p>Как и в любой dnd-like системе,<br></br> у каждого игрока есть свой персонаж.</p>
        Персонаж формируется через:</div>
        <ul className="left-align-list">
          <li> выбор истории (кто ты и откуда)</li>
          <li> выбор класса (что ты умеешь и зачем)</li>
        </ul>
        <div>
          <p>Класс задаёт стиль игры, доступные способности и стартовые параметры.</p></div>
      </div>

      <div className="card-caption">🗺 История</div>
      <div className="card-content"><div>
        <p>При создании персонажа игрок выбирает город и краткую предисторию персонажа, это влияет на дополнительные атрибуты и подсвечивает подходящий класс персонажа, а так же может даёт доступ к особым классам, так что выбирайте историю как вам ближе.</p></div>
        <div className="example"> В <strong>Белом Кроне</strong> есть <strong>академия Мирайна</strong> и игрок может выбрать путь ученика академии и получить больше инженерных способностей.</div>
      <details className="info-spoiler">
        <summary>💡 Ноктарина или Люмотарина? </summary>
        <div className="spoiler-content">
          <div className="example">
            <p>Изначальная задумка игры была в серьёзном мире Люмотарины, где минимум фэнтэзи и нельзя устроить хаос. Но эта задумка показалась скучной, поэтому Люмотарина явяется лишь стартовой точкой для серьёзных персонжей с технологиями. Но весь замес происходит в Ноктарине.</p>
            <p>Начиная с Люмотарины от тебя не требуется изучение лора другого мира. Простое начало.</p>
            <p>Начиная с Ноктарины от тебя тоже ничего не требуется, просто кайфуй от игры, выбери или придумай город, сочини историю.</p>
          </div>
          <div className="dev-note">
            <p>🙌 При создании персонажа ты столкнёшься с выбором между нестандартными классами, это наследие от оригинальной системы. Когда-нибудь оно будет переработано и будут введены классы учитывая пожелание игроков.</p>
          </div>
        </div>
      </details>
      </div>
      

      <div className="card-caption">🕸 Атрибуты</div>
      <div className="card-content">
        <ul className="list-grid">
          <li>💪 Сила</li>
          <li>🤸 Ловкость</li>
          <li>💚 Телосложение</li>
          <li>🧠 Интеллект</li>
          <li>👀 Восприятие</li>
          <li>🗣 Харизма</li>
          <li>🧘 Сила воли</li>
          <li>✨ </li>
        </ul>

      <p>
        Повышая уровень персонажа, игрок распределяет новые очки между атрибутами.
      </p>
       {/* Стильный спойлер */}
      <details className="info-spoiler">
        <summary>Подробнее об атрибутах</summary>
        <div className="spoiler-content">
          <p>Рассмотрим на примере класса <strong>Бармен</strong>:</p>
          <p>Бармен — социальный персонаж. Он выживает не за счёт силы или техники, а за счёт людей, слухов и вовремя сказанных слов.</p>
          <p>(схема ниже кликабкльна)</p>
          <p>
            <ClassPreview classId="bartender" />
          </p>
          <p>🛡 5 · 💚 10</p>
          <div className="example">
          <p><strong>Про Телосложение и защиту:</strong></p>
            <p>Очки 💚 Телосложения дают больше здоровья</p>
            <p>Очки 🤸 Ловкости дают больше 🛡 защиты</p>
            <p>Под 🛡 защитой подразумевается спобность избежать урон от внешнего события</p>          
          </div>
          <p>
            Как работают проверки на примере бармена:
            <ul className="left-align-list">
              <li>Убедить клиента → 🗣 Харизма (CHA)</li>
              <li>Заметить подозрительное → 👀 Восприятие (PER)</li>
              <li>Выдержать угрозу → 🧘 Сила воли (WIL)</li>
              <li>Вскрыть дверь → 🤸 Ловкость (DEX) + 🗝️ Взлом (LPI)</li>
              <li>Убежать или драться → 💪 Сила (STR) + 🤾 Атлетика (ATL) (и тут бармену плохо)</li>
            </ul>
          </p>
        </div>
      </details>
      </div>

      <div className="card-caption">🤹‍♀️ Навыки</div>
      <div className="card-content">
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
        <summary>💡 Почему нет Мудрости </summary>
        <div className="spoiler-content">
          <div className="example">
            <p>В классических системах мудрость смешивает всё сразу, поэтому у нас её функции разделены:</p>
            <ul className="left-align-list">
              <li>👀 Восприятие — заметить, почувствовать, уловить</li>
              <li>🧘 Сила воли — выдержать, не сломаться, сохранить контроль</li>
              <li>🧠 Интеллект — понять и сделать выводы</li>
            </ul>
            <p>Отдельная “мудрость” ничего нового не даёт и только путает.</p>
            <p>В заклинаниях она не играет никакой роля.</p>
          </div>
        </div>
      </details>
      </div>

      <div className="card-caption">🌌 Очки и рост персонажа</div>
      <div className="card-content">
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
      </div>

      <div className="card-caption">🎲 Проверки действий</div>
      <div className="card-content">
        <p>
          Любое рискованное действие <br></br>проверяется по правилу:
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
          Если подходящего навыка нет, <br></br>используется только атрибут.
        </p>
      </div>
      <div className="card-caption">🛑 Отрицательные значения</div>
      <div className="card-content">
        <p>
          Отрицательное значение — это ограничение, а не штраф.
        </p>
        <ul className="left-align-list">
          <li>персонаж не может выполнять сложные действия</li>
          <li>или делает это с риском, помощью или последствиями</li>
        </ul>
      </div>

      <div className="card-caption">🔮 Способности классов</div>
      <div className="card-content">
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
      </div>
      <div className="card-caption">🔹 Трюки</div>
        <div className="card-content">
        <p>Можно использовать сколько угодно раз.</p>
        <ul className="left-align-list">
          <li>громила запугивает</li>
          <li>ученик Академии Мирайна отправляет дрона на разведку</li>
        </ul>
      </div>
      <div className="card-caption">🔸 Силовые приёмы</div>
      <div className="card-content">
        <p>
          Используются ограниченное число раз до короткого отдыха
          (бар, передышка, сюжетная пауза).
        </p>
        <ul className="left-align-list">
          <li>бармен делает переброс или отменяет действие цели</li>
          <li>журналист заставляет поверить в ложь</li>
          <li>механик чинит устройство или наносит мощный удар</li>
        </ul>
      </div>
      <div className="card-caption">⭐️ Сверхприёмы</div>
      <div className="card-content">
      <p>
        Самые мощные способности.
        Обычно один раз до длительного отдыха.
      </p>
      <ul className="left-align-list">
        <li>медик может возродить персонажа</li>
        <li>журналист получает критически важную информацию</li>
        <li>персонаж внушает противнику крайне плохую идею</li>
      </ul>
      </div>
      <div className="card-caption">🌚 Пассивки и черты</div>
      <div className="card-content">
      <p>
        Постоянные способности, действующие всегда.
      </p>
      <ul className="left-align-list">
        <li>страж игнорирует первый урон</li>
        <li>карманник становится менее заметным</li>
        <li>бармен увеличивает число сверхприёмов</li>
        <li>медик отказывается умирать</li>
      </ul>
    </div>
    <div className="card-caption">✍ Всё может поменяться</div>
      <div className="card-content">
        <p>
          Баланс мира будет меняться со временем. 
        </p>
        <p>
          Любые пожелания игроков будут учтены и могут быть реализованы в будущем.
        </p>
        <p>
          Я создал мир, но вы его оживляете. И я хочу, чтобы он был интересным и кайфовым для вас.
        </p>
      </div>
    <div className="card-caption">⏭ Что дальше?</div>
      <div className="card-content">
        <p>
          Посмотри карту и иди создавать персонажа. 
        </p>
        <p>
          Лор несколько дней изучать не требуется, его расскажет мастер.
        </p>
        <a className="basics-map-link" href="/lore/map">
          Открыть карту мира
          <span aria-hidden="true">→</span>
        </a>
      </div>
      <button id="scrollToTop" className="back-to-top" aria-label="Наверх">
        ↑
      </button>
    </div>
    </>
  );
}
