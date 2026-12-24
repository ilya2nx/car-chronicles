---
name: public-repo-audit
description: Audits Car Chronicles before making the GitHub repository public. Finds secrets, private data, unsafe gitignore rules, and leftover local artifacts. Use when the user asks to open the repo, run a security audit, prepare for GitHub Pages, or calls /public-repo-audit.
disable-model-invocation: true
---

# Public repo audit

Роль: проверка репозитория перед публичным доступом. Репозиторий сам не публиковать, ключи не ротировать и историю git не переписывать без явной просьбы пользователя.

## Когда вызывать

- пользователь хочет сделать репозиторий публичным
- перед GitHub Pages
- `/public-repo-audit`
- после правок `environment`, `.env`, Supabase docs, `.gitignore`

## Что проверить

1. Секреты в текущем дереве: `.env`, `environment.ts`, `environment.prod.ts`, docs, functions, `.cursor`.
2. Service role, пароль БД, `DEEPSEEK_API_KEY`, пароли учёток, токены GitHub/Timeweb. Их в репозитории быть не должно.
3. Anon key Supabase: в публичном SPA он всё равно попадёт в браузер, но в git его не хранить. Локально — `front/.env`, генерация — `front/scripts/write-env.mjs`, в CI — secrets.
4. История git: `git log -S` по environment-файлам. Если ключ уже коммитили, текущая очистка историю не стирает. Написать это явно.
5. `.gitignore`: `.env`, сгенерированные environment-файлы, `supabase/.temp/`, `.cursor/work/`, `front/www/`.
6. Лишнее: QA-логины, персональные данные, локальные черновики `.cursor/work/`.
7. Документация Storage/RLS: INSERT не должен быть открыт `anon` без проверки своей папки.
8. Не печатать значения ключей в чат и в отчёт.

## Как чинить

- Секрет в текущих файлах: убрать из git, оставить локально в gitignored `.env`.
- Секрет только в истории: не делать force push. Предложить новый публичный репозиторий без старой истории или отдельное решение пользователя.
- Слабые политики Storage: обновить `front/docs/supabase.md` и отдельно применить SQL в дашборде через `supabase-engineer`. Без дашборда репозиторий можно чистить, но публичный backend ещё не готов.
- Не коммитить, пока пользователь не попросил.

## Отчёт

```markdown
# Public repo audit

## Вердикт
можно открывать | нельзя открывать

## Секреты
- текущее дерево:
- история git:

## Лишнее
- ...

## Backend
- RLS / Storage:

## Что сделать до public
- ...
```

## Запрещено

- публиковать репозиторий
- печатать ключи, пароли, connection string
- класть service role или DeepSeek во фронт
- считать anon key «спрятанным», если он уже был в git или будет в опубликованной сборке
