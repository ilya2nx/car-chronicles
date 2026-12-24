# Car Chronicles — Product Specification

Краткая спецификация: что уже в продукте и что осталось перед бетой.  
Детали моделей и кода — в `src/app/models/` и `.cursor/rules/`.

**Подробная документация:**

- [docs/supabase.md](docs/supabase.md) — SQL, RLS, Storage
- [docs/ai-insights.md](docs/ai-insights.md) — ИИ-советы: архитектура, промпт, защита
- [docs/insight-rules.md](docs/insight-rules.md) — запасные советы по журналу, когда модель не отвечает
- [docs/deploy.md](docs/deploy.md) — выкладка PWA на GitHub Pages
- [../AGENTS.md](../AGENTS.md) — контекст для продолжения работы в публичном репозитории
- [docs/deepseek.md](docs/deepseek.md) — архивный черновик DeepSeek, не спецификация
- [roadmap.md](roadmap.md) — подробный план задач до беты

---

## Содержание

- [Контекст](#контекст)
- [Часть 1. Реализовано](#часть-1-реализовано)
- [Часть 2. К реализации](#часть-2-к-реализации)
- [Справочник](#справочник)
- [План перед деплоем](#план-перед-деплоем)
- [Метрики и после бета](#метрики-и-после-бета)

---

## Контекст

**Car Chronicles** — PWA для ведения цифровой истории автомобиля: лента событий, расходы, шеринг, премиальный iOS-подобный UI.

| Аспект | Ориентир |
|--------|----------|
| Стек | Ionic 7+ / Angular, Supabase, Capacitor |
| Дизайн | [iOS HIG](https://developer.apple.com/design/human-interface-guidelines/) |
| Стандарты кода | `.cursor/rules/angular-ionic-standards.mdc` |

---

## Часть 1. Реализовано

### Аутентификация и защита маршрутов

- Регистрация / вход (email + пароль), выход
- `authGuard` на `/tabs` и `/settings`

### Гараж и автомобили

- До беты одно авто на пользователя: добавление при пустом гараже, редактирование, фото (`car-photos`). Несколько авто — после беты, если будет спрос
- Карточка авто: лента событий, FAB «добавить событие», блок советов за последние 90 дней
- Pull-to-refresh на гараже и карточке авто

### События (4 типа)

| Тип | Ключевые поля |
|-----|----------------|
| `refuel` | литры, цена/л, сумма, пробег |
| `photo` | фото, подпись |
| `wash` | тип мойки, стоимость, опц. фото |
| `service` | название работы, стоимость |

- Общая лента `/tabs/feed` (все события, с привязкой к авто)
- Редактирование и удаление (long press → меню), очистка Storage для фото
- Pull-to-refresh на ленте

### Фильтрация ленты событий (`/tabs/feed`)

| Фильтр | Варианты |
|--------|----------|
| Тип | Все / заправки / фото / сервис / мойки |
| Дата | 7 / 30 / 90 дней, весь период, произвольный диапазон |
| Пробег | от–до в выбранных единицах (опц.) |
| Стоимость | от–до в выбранной валюте (опц.) |

- Иконка фильтра в хедере → bottom sheet (`FeedFilterModalComponent`), бейдж активных фильтров (iOS HIG), «Сбросить все» / «Применить»
- Клиентская фильтрация загруженной ленты; сохранение в `@capacitor/preferences` (`FeedFilterService`, ключ `feed-event-filter`)
- Модель: `src/app/models/filter.model.ts` — `EventFilter`, пресеты `FilterPreset`; утилита `src/app/utils/event-filter.util.ts`

### Виральность

- Шеринг карточки авто (canvas + Capacitor Share / Web Share API)
- Шеринг статистики с `/tabs/stats`: текст для мессенджеров и картинка-коллаж (фото авто, цифры, мини-график расходов), системный share, для текста запасной буфер обмена

### Профиль (`/tabs/profile`)

- Аватар (камера / галерея, удаление), email, редактируемое имя
- Краткая статистика (авто, события, расходы, дата регистрации)
- Выход, переход в настройки

### Настройки (`/settings`)

- Тема: светлая / тёмная / системная (`@capacitor/preferences`)
- Акцентный цвет, единицы (км/ми), валюта (₽/$/€): применяются на экранах, формах, фильтре ленты и карточке шеринга. Пробег в базе хранится в километрах и пересчитывается для отображения; суммы не конвертируются, меняется только символ валюты
- Уведомления — заглушка «Скоро»
- Экспорт CSV/JSON: кавычки в ячейках CSV экранируются один раз
- Удаление аккаунта: Edge Function `delete-account` удаляет пользователя Auth, профиль, автомобили, события и файлы Storage. Повторный вход старым паролем невозможен

### Инфраструктура

- Заголовок документа: `Car Chronicles`
- Supabase: `profiles`, `cars`, `event_types`, `car_events`, `ai_insight_cache`, `ai_insight_usage`, RLS, бакеты `avatars`, `car-photos`, `events`. Ключи `car_events.metadata` в документации: `price_per_liter`, `image_url`, `wash_type`, `service_type`, `parts_cost`. Удаление аккаунта — Edge Function `delete-account`. Советы — Edge Function `ai-insights`
- `PhotoCaptureService` — камера/галерея вместо `<input type="file">`
- Модели: `car`, `event`, `user`, `settings`, `filter`, `stats`, `ai-insight` — см. `src/app/models/`
- Статистика: `/tabs/stats`, селектор периода, карточки метрик, линейные графики расходов по месяцам, пробега и л/100 км, столбцы расходов по категориям и круговая диаграмма типов событий (`chart.js` + `ng2-charts`). При одном авто селектор автомобиля скрыт. Если одометра меньше чем у двух событий, график пробега показывает заглушку. Если мало заправок с пробегом, график расхода топлива показывает заглушку. Расчёт — `stats.model.ts`, `stats.util.ts` и кэш `stats-cache.util.ts`, валюта и единицы из настроек
- ИИ-советы: блок на карточке авто и на `/tabs/stats`. Клиент вызывает `AiService` → Edge Function `ai-insights` телом с `carId`, периодом, валютой и единицами, без промпта и сырого журнала. Функция проверяет JWT, читает авто и события пользователя, санитизирует текст, при наличии `DEEPSEEK_API_KEY` вызывает DeepSeek, иначе отдаёт правила. Кэш 24 ч, не больше 5 ручных обновлений в сутки. Без ключа, сети или валидного JSON показываются 2–4 карточки по журналу: расход между заправками, траты, сервис и пробелы в данных. Карточки «Журнал ведётся» больше нет. Текст только через интерполяцию. Подробности: [docs/ai-insights.md](docs/ai-insights.md), каталог правил: [docs/insight-rules.md](docs/insight-rules.md)

### Текущий роутинг

```
/auth/login | /auth/register
/tabs/garage | /tabs/garage/car/:id | add-car | add-event
/tabs/feed
/tabs/stats
/tabs/profile
/settings
```

Tab-bar: **Гараж · Лента · Статистика · Профиль** (4 вкладки).

---

## Часть 2. К реализации

Приоритет: PWA и деплой → аналитика.

### 2.1 Статистика в цифрах

Сделано: вкладка `/tabs/stats`, селекторы и карточки метрик.

---

### 2.2 Статистика в графиках

Сделано: на `/tabs/stats` линейные графики расходов по месяцам, пробега и л/100 км, столбцы расходов по категориям, круговая диаграмма долей по типам событий, chart.js + ng2-charts, подсказки, читаемость в светлой и тёмной теме, кэш расчётов метрик и рядов.

Ещё нет: «Экспорт» PDF/CSV отчёта на вкладке статистики.

---

### 2.3 Шеринг статистики

Сделано: кнопка «Поделиться» на `/tabs/stats`, выбор текста или картинки, текст с авто/периодом/цифрами, canvas-коллаж с фото, 3–4 цифрами, мини-графиком расходов и подписью Car Chronicles, системный share. QR на коллаже нет.

---

### 2.4 ИИ-советы (DeepSeek + Supabase Edge Function)

Сделано: блок советов на карточке авто и на статистике, `AiService`, Edge Function `ai-insights`, кэш 24 ч, лимит 5 ручных обновлений в сутки, fallback по правилам из **[docs/insight-rules.md](docs/insight-rules.md)**. На заполненном журнале показываются 2–4 карточки с цифрами. Клиент не шлёт промпт. Для ответов модели нужен секрет `DEEPSEEK_API_KEY` в Edge Secrets и баланс DeepSeek; без них остаются правила.

Ещё нет: живые ответы модели, пока нет баланса DeepSeek.

→ Полная спецификация: **[docs/ai-insights.md](docs/ai-insights.md)** (промпт, инъекции, валидация, fallback).

---

### 2.5 PWA и production

Сделано: `@angular/pwa`, manifest `Car Chronicles`, иконки 72–512 и maskable, apple-touch-icon, service worker только в production. Кэшируются оболочка и статика. Запросы журнала к Supabase не кэшируются. Production-сборка ходит в тот же публичный Supabase-проект. Бета открыта на GitHub Pages: `https://ilya2nx.github.io/car-chronicles/`. Параметры выкладки в [docs/deploy.md](docs/deploy.md).

Ещё нет: свой домен. Для первой беты он не обязателен.

### 2.6 Уведомления (после деплоя, низкий приоритет)

- ТО, страховка, смена шин — сейчас заглушка в настройках

### 2.7 Аналитика

События PostHog / Amplitude (добавить при внедрении):

`filter_applied`, `stats_viewed`, `chart_interacted`, `stats_shared`, `insight_clicked`, `insight_dismissed`, `ai_insights_requested` — плюс уже релевантные: `event_added`, `theme_changed`, `data_exported` и др.

### Целевой роутинг (после 2.1)

```
/tabs/garage | /tabs/feed | /tabs/stats | /tabs/profile
/settings
```

---

## Справочник

### Стек

| Слой | Технологии |
|------|------------|
| Frontend | Ionic 7+, Angular, RxJS, SCSS, standalone components |
| Backend | Supabase (Auth, Postgres, Storage, Realtime) |
| Mobile | Capacitor: camera, share, preferences, filesystem |
| Графики | chart.js, ng2-charts |

### База данных (кратко)

| Таблица | Назначение |
|---------|------------|
| `profiles` | email, full_name, avatar_url |
| `cars` | user_id, brand, model, year, vin, image_url, initial_mileage |
| `event_types` | refuel, photo, wash, service |
| `car_events` | date, odometer, notes, cost, metadata (jsonb) |

→ SQL, RLS, Storage, чеклисты 403: **[docs/supabase.md](docs/supabase.md)**.

### Переменные окружения

Локально ключи лежат в `front/.env` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`). Скрипт `npm run set-env` собирает `src/environments/environment.ts` и `environment.prod.ts`: `supabaseUrl`, `supabaseKey` (anon), `appName`, `appVersion`. Эти два файла и `.env` в git не хранятся. В CI те же значения задаются переменными окружения. Service role во фронт не кладётся.

### Ссылки

- [Ionic Angular](https://ionicframework.com/docs)
- [Supabase JS](https://supabase.com/docs/reference/javascript)
- [Capacitor](https://capacitorjs.com/docs)
- [Angular PWA](https://angular.io/guide/service-worker-intro)
- [iOS HIG](https://developer.apple.com/design/human-interface-guidelines/)

---

## План перед деплоем

Подробные задачи — в [roadmap.md](roadmap.md). Сначала закрывается оставшийся MVP, затем статистика.

| Этап | Фокус |
|------|--------|
| **A** | Заголовок, CSV, документация `metadata`, полное удаление аккаунта — сделано |
| **B** | Модель статистики и вкладка `/tabs/stats` — сделано |
| **C** | Графики статистики и кэш расчётов сделаны |
| **D** | Шеринг статистики, ИИ-советы, PWA и GitHub Pages сделаны; дальше бета |

---

## Метрики и после бета

### Цели бета

| Метрика | Цель |
|---------|------|
| PWA на экран | >50% |
| Профиль (имя/аватар) | >70% |
| Событие в 1-ю неделю | >80% |
| Шеринг карточки авто | >30% |
| Вкладка «Статистика» | >60% |
| Фильтры ленты | >40% |
| Retention D7 | >40% |

### После бета (бэклог)

- Push-напоминания (ТО, страховка, шины)
- Несколько авто — если есть спрос
- Интеграции (Автотека, сервисы)
- Монетизация / премиум (расширенный ИИ)
