# Car Chronicles — контекст для продолжения работы

Рабочий репозиторий: публичный [ilya2nx/car-chronicles](https://github.com/ilya2nx/car-chronicles), ветка `main`.

Архив с полной историей: приватный [ilya2nx/car-chronicles-private](https://github.com/ilya2nx/car-chronicles-private). Историю архива не переписывать, не делать force-push и не переносить старые коммиты в публичный репозиторий.

Бета: [https://ilya2nx.github.io/car-chronicles/](https://ilya2nx.github.io/car-chronicles/).

## С чего читать

- Продукт: [front/spec.md](front/spec.md)
- Текущее состояние: [front/progress.md](front/progress.md)
- План: [front/roadmap.md](front/roadmap.md)
- Выкладка: [front/docs/deploy.md](front/docs/deploy.md)
- База, RLS, Storage: [front/docs/supabase.md](front/docs/supabase.md)
- Правила кода и ролей: `.cursor/rules/`, `.cursor/skills/`

Задачи 1–12 в roadmap закрыты. Дальше — бета. После беты: уведомления, аналитика, несколько авто при спросе. Пока нет баланса DeepSeek, советы идут по правилам из [front/docs/insight-rules.md](front/docs/insight-rules.md). В гараже до беты одно авто на пользователя.

## Локальный запуск

Нужен Node.js 22.12+. Приложение лежит в `front/`.

1. Скопировать `front/.env.example` в `front/.env`.
2. Заполнить `SUPABASE_URL` и `SUPABASE_ANON_KEY`. Файл `.env` в git не попадает, в новом клоне его нужно создать заново.
3. В `front`: `npm install`, затем `npm start`.

На Windows надёжная команда для локального сервера:

```bash
node scripts/write-env.mjs
npx ng serve --host localhost --port 8100
```

`npm start -- --host localhost --port 8100` в PowerShell может сломать аргументы `ng serve`.

Локальный `ng serve` открывается с `base href` `/`. Production для GitHub Pages собирается с `--base-href /car-chronicles/`.

## Секреты

В репозиторий не класть: `front/.env`, сгенерированные `environment.ts` и `environment.prod.ts`, service role, пароль базы, `DEEPSEEK_API_KEY`, пароли учёток.

Anon-ключ Supabase нужен фронту и попадает в браузерную сборку, но в git его не хранить. В GitHub Actions публичного репозитория уже заданы secrets `SUPABASE_URL` и `SUPABASE_ANON_KEY`.

Проект Supabase: `https://vrxrwecoqrynbddqnfoi.supabase.co`. В Authentication → URL Configuration уже стоят Site URL `https://ilya2nx.github.io/car-chronicles/` и redirect `https://ilya2nx.github.io/car-chronicles/**`, плюс локальный `http://localhost:8100/**`.

## Выкладка

Workflow `.github/workflows/github-pages.yml` запускается при push в `main` или `dev`. После push в `main` Pages обновляется сам. Подробности: [front/docs/deploy.md](front/docs/deploy.md).

## Проверки

UI и сценарии смотреть в мобильном viewport **390×844**. Если менялась вёрстка, tab-bar, модал или форма — дополнительно **375×667**. Десктопный скриншот проверкой UI не считается.

Перед завершением правок во `front`: `npm run format`, затем `npm run lint`.
