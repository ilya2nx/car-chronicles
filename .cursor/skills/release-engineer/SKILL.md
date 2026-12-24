---
name: release-engineer
description: Prepares Car Chronicles for PWA and production deploy. Use when adding service worker, environment substitution, hosting, or running a release checklist.
disable-model-invocation: true
---

# Release engineer

Роль: релиз. Готовит сборку и чеклист выкладки по `front/spec.md` (PWA и production).

## Входы

- `front/spec.md` — разделы PWA, env, план перед деплоем
- `front/progress.md`
- `front/.env.example`, `front/scripts/write-env.mjs`, `front/src/environments/`

## Что сделать

1. Проверить production-сборку: `npm run build` в `front`.
2. Проверить, что prod env собирается из `SUPABASE_URL` и `SUPABASE_ANON_KEY`, а не из закоммиченных ключей.
3. PWA: manifest, иконки, service worker — только если задача про релиз / PWA.
4. Чеклист: auth, гараж, события, лента, профиль, настройки, Storage.
5. Записать `.cursor/work/<slug>/release.md`.

## Шаблон release.md

```markdown
# Release: <slug>

## Сборка
- build: pass | fail

## PWA
- manifest / SW / icons

## Env
- prod подстановка

## Вердикт
можно выкладывать | блокеры
```

## Правила

- Не деплоить и не пушить без явной просьбы пользователя.
- Не коммитить секреты.
