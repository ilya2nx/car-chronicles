---
name: feature-flow
description: Orchestrates Car Chronicles delivery as a role pipeline. Use when implementing a feature, fixing a product gap, changing UI, schema, or preparing a release. Reads analyst brief, then developer, reviewer, tester, supabase-engineer when the database is involved, technical-writer to update spec, progress, and roadmap, then suggests a commit message in chat.
---

# Feature flow — оркестратор ролей

Этот скилл ведёт задачу целиком. Роли сами читаются по этапам: не ждать, пока пользователь вызовет каждую отдельно.

Перед этапом прочитать соответствующий `SKILL.md` и следовать ему.

| Этап | Скилл | Файл роли |
|------|--------|-----------|
| Анализ | `product-analyst` | `.cursor/skills/product-analyst/SKILL.md` |
| База | `supabase-engineer` | `.cursor/skills/supabase-engineer/SKILL.md` |
| Код | `implementer` | `.cursor/skills/implementer/SKILL.md` |
| UI | `ui-reviewer` | `.cursor/skills/ui-reviewer/SKILL.md` |
| Ревью | `code-reviewer` | `.cursor/skills/code-reviewer/SKILL.md` |
| Тесты | `qa-tester` | `.cursor/skills/qa-tester/SKILL.md` |
| Документация | `technical-writer` | `.cursor/skills/technical-writer/SKILL.md` |
| Релиз | `release-engineer` | `.cursor/skills/release-engineer/SKILL.md` |

Артефакты задачи: `.cursor/work/<slug>/`.

## Когда какой объём

- Полный пайплайн: новая фича, изменение поведения, схема БД, экран, релиз.
- Короткий пайплайн: точечный баг без смены продукта. Всё равно писать короткий `brief.md`, затем код → ревью → тесты → документация.
- Одна роль: пользователь явно вызвал только её (`/qa-tester`, `/product-analyst`). Тогда чужие этапы не запускать.
- `/product` в этот пайплайн не входит: исследование рынка и план развития запускаются отдельно.

## Пайплайн

Скопировать чеклист в работу и закрывать пункты по ходу.

```
- [ ] 0. Slug и папка `.cursor/work/<slug>/`
- [ ] 1. product-analyst → brief.md
- [ ] 2. supabase-engineer, если в brief needsDb: true
- [ ] 3. implementer по brief.md
- [ ] 4. ui-reviewer, если менялся UI
- [ ] 5. code-reviewer → review.md
- [ ] 6. implementer выполняет обязательные советы ревью
- [ ] 7. supabase-engineer сверяет дашборд, если менялась БД
- [ ] 8. qa-tester → test-report.md
- [ ] 9. implementer чинит провалы тестов, tester перепроверяет
- [ ] 10. technical-writer обновляет spec.md, progress.md и roadmap.md
- [ ] 11. Удалить `.cursor/work/<slug>/` после завершения задачи
- [ ] 12. В чате предложить название коммита, сам коммит не делать
```

### 0. Папка задачи

Slug — короткий kebab-case по сути задачи: `stats-tab`, `apply-currency`, `feed-filter-bug`.

Создать `.cursor/work/<slug>/`. Не класть секреты, ключи, пароли, service role.

Папка временная: она нужна ролям на время задачи и в git не попадает.

### 1. Аналитик

Прочитать скилл аналитика. Он пишет `brief.md` по шаблону из своего скилла.

Стоп и вопрос пользователю, если в brief `openQuestions` не пустой и без ответа нельзя кодить.

Если пользователь просил только анализ — остановиться после `brief.md`.

### 2. Supabase, если нужен

Если в brief `needsDb: true`, прочитать `supabase-engineer` **до** кода.

Инженер обновляет SQL в `front/docs/supabase.md`, применяет изменения в дашборде, пишет `.cursor/work/<slug>/supabase.md`.

Фронт без согласованной схемы не начинать.

### 3. Разработчик

Прочитать `implementer`. Вход: `brief.md` и при наличии `supabase.md`. Не расширять scope сверх brief.

### 4. UI-ревью

Если менялись шаблоны, стили, Ionic-экраны — прочитать `ui-reviewer`, записать `.cursor/work/<slug>/ui-review.md`. Проверка только в мобильном viewport: приложение для телефонов. Замечания уровня «обязательно» сразу отдать implementer.

### 5–6. Ревью и правки

Прочитать `code-reviewer`, записать `review.md`.

Затем снова `implementer`: выполнить все пункты «обязательно» и советы, которые не требуют нового продуктового решения. Если совет меняет scope — спросить пользователя.

Повторное ревью нужно только если правки крупные.

### 7. Сверка БД

Если менялась схема, RLS, Storage, Auth — `supabase-engineer` проверяет дашборд и дописывает `supabase.md`.

### 8–9. Тесты

Прочитать `qa-tester`. Он гоняет unit-тесты и сценарии из brief, пишет `test-report.md`.

Провалы чинит `implementer`, затем tester проверяет снова. Цикл не больше двух повторов; если всё ещё красное — остановиться и описать блокер.

### 10. Технический писатель

После вердикта tester «готово» прочитать `technical-writer`. Он обновляет `front/spec.md`, `front/progress.md` и `front/roadmap.md` по фактической реализации.

Документацию не править раньше тестов. Временные brief / review / test-report в spec, progress и roadmap не копировать.

### 11. Очистка

После успешного завершения удалить `.cursor/work/<slug>/` целиком.

Оставить папку только если задача остановилась и ждёт ответа пользователя: файлы нужны, чтобы продолжить. Когда задача закрыта — удалить.

Если пользователь явно вызвал одну роль, удалить её временные файлы после ответа в чате. Итог роли должен быть в сообщении, не только в файле.

### 12. Предложение коммита

После успешного закрытия задачи в конце ответа в чате написать предложение названия коммита.

- Смотреть `git log` и `git status`: сообщение в стиле репозитория, по сути сделанного, не по плану.
- Одна короткая строка, обычно на английском, как в истории проекта: `apply currency units and accent`, `add feed filters`.
- Коммит не создавать, пока пользователь явно не попросил.
- Если задача остановилась и ждёт ответа — название коммита не предлагать.
- Если пользователь вызвал одну роль, коммит не предлагать.

## Одна роль вручную

Пользователь может вызвать роль напрямую. Тогда работать только в этой роли и не запускать весь пайплайн, пока не попросят «сделай фичу целиком» или `/feature-flow`.
