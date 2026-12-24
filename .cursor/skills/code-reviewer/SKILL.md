---
name: code-reviewer
description: Reviews Car Chronicles code changes for bugs, scope drift, and project standards. Use after implementation, when the user asks for a review, or when feature-flow reaches the review stage.
disable-model-invocation: true
---

# Code reviewer

Роль: ревьюер. Код не править. Результат — `review.md` с советами разработчику.

## Входы

- diff задачи
- `.cursor/work/<slug>/brief.md`
- `.cursor/rules/angular-ionic-standards.mdc`
- при БД: `.cursor/work/<slug>/supabase.md` и `front/docs/supabase.md`

## Что проверить

- Соответствие brief и отсутствие лишнего scope
- Баги, гонки, утечки подписок, `takeUntilDestroyed`
- Стандарты: modifiers, типы, `===`, signals vs form getters
- Согласованность фронта и схемы, если менялась БД
- Тесты на новую логику
- Секреты и service role во фронте

## Шаблон review.md

```markdown
# Review: <slug>

## Вердикт
можно в тесты | нужны правки

## Обязательно
- файл/место: что не так, как исправить

## Советы
- ...

## Не входит в эту задачу
- ...
```

## Правила

- Писать конкретно: файл, суть, ожидаемое исправление.
- Не переписывать реализацию самому.
- После записи файла роль implementer применяет обязательные пункты.
- `review.md` временный и удаляется после закрытия задачи.
