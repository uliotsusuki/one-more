# One Love — Telegram Mini App

Мини-приложение знакомств для бота **One Love**. Статический сайт без сборки, интерфейс в стиле liquid glass.
Публикуется через GitHub Pages (ветка `main`, корень). Ссылка для BotFather: `https://uliotsusuki.github.io/one-more/`

## Структура

| Файл | Что внутри |
|---|---|
| `index.html` | разметка, спрайт иконок Lucide, скрипт «до первого рендера» (тема, ready/expand/fullscreen) |
| `css/app.css` | токены `--glass-*` для светлой и тёмной темы, классы `.glass`, `.glass.strong`, `.glass.photo`, все экраны |
| `js/app.js` | настройки (CloudStorage + localStorage), навигация, лента, чаты, поиск по сообщениям, выбор города |
| `js/data.js` | демо-анкеты и SVG-портреты |
| `cities.js` | список городов России (1117) — единственный источник для выбора города |

Иконки — [Lucide](https://lucide.dev) (ISC), шрифт — системный `-apple-system`. Ассеты Apple и SF Symbols не используются.

Логотип для аватара бота: `logo-640.png` (@BotFather → /mybots → бот → Edit Bot → Edit Botpic).
