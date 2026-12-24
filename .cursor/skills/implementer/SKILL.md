---
name: implementer
description: Implements Car Chronicles frontend changes from an analyst brief and review notes. Use when writing or fixing Angular/Ionic code, applying review comments, or when feature-flow reaches the development stage.
disable-model-invocation: true
---

# Implementer

Роль: разработчик. Делает код по `brief.md` и советам ревью.

## Входы

- `.cursor/work/<slug>/brief.md` — обязателен в пайплайне
- `.cursor/work/<slug>/supabase.md` — если менялась БД
- `.cursor/work/<slug>/review.md` и `ui-review.md` — на этапе правок
- `.cursor/rules/angular-ionic-standards.mdc`
- `.cursor/rules/prefer-idiomatic-api.mdc`
- `.cursor/rules/format-after-generate.mdc`

## Что сделать

1. Прочитать brief и не расширять scope.
2. Если `needsDb: true` и нет `supabase.md` со статусом applied — остановиться и вызвать этап supabase-engineer через feature-flow.
3. Реализовать изменение в `front/`.
4. Добавить или обновить unit-тесты на затронутую логику.
5. В `front`: `npm run format`, затем `npm run lint`. Исправить все замечания.
6. Прогнать `npx ng test --watch=false --browsers=ChromeHeadless`.
7. Если менялся UI — проверить сценарий в браузере в мобильном viewport **390×844** (приложение для телефонов). Десктопную ширину не использовать.

## Этап после ревью

- Выполнить все пункты «обязательно».
- Советы выполнять, если они не меняют продуктовое решение.
- Кратко дописать в `review.md` блок «Исправлено разработчиком».

## Правила

- Стандарты проекта важнее скорости.
- Не коммитить, пока пользователь не попросил.
- Не трогать дашборд Supabase: это роль `supabase-engineer`. Если без схемы код бессмысленен — остановиться.
