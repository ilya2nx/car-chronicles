# Выкладка на GitHub Pages

Бета открыта как статический Angular/Ionic PWA на GitHub Pages.

Адрес: `https://ilya2nx.github.io/car-chronicles/`.

Рабочий репозиторий: `https://github.com/ilya2nx/car-chronicles`. Старый репозиторий с историей остаётся приватным: `https://github.com/ilya2nx/car-chronicles-private`.

## Ветки

| Ветка | Зачем | Что происходит при push |
|-------|--------|-------------------------|
| `dev` | разработка | CI: lint, unit-тесты, production-сборка. На сайт ничего не выкладывается |
| `main` | проверенный релиз | lint, unit-тесты, сборка и публикация беты |

Локальная папка `front/www` — результат `npm run build`. В git она не хранится. На Pages попадает артефакт сборки из GitHub Actions, а не закоммиченный `www`.

## Как выкладывается

1. Фича делается и проверяется в `dev`.
2. Pull request из `dev` в `main`. На PR снова запускается CI.
3. После merge в `main` workflow `.github/workflows/github-pages.yml` запускается сам. Его можно запустить вручную из Actions, только с ветки `main`.
4. В `front` выполняются lint, `npm test` (он сам собирает environment из secrets) и `npm run build -- --base-href /car-chronicles/`.
5. `SUPABASE_URL` и `SUPABASE_ANON_KEY` берутся из secrets репозитория.
6. `index.html` копируется в `404.html`, чтобы маршруты SPA открывались напрямую.
7. GitHub Pages публикует `front/www`. Если lint или тесты красные, сайт не обновляется.

Пока service worker не подхватит новую версию, телефон может ещё короткое время показывать старую оболочку. Обычно помогает повторное открытие приложения.

Локальный `ng serve` остаётся на `/`.

## После смены адреса

В Supabase: Authentication → URL Configuration добавить `https://ilya2nx.github.io/car-chronicles/` в Site URL и Redirect URLs.

## Timeweb

Платный хостинг Timeweb можно подключить позже. Для него `base href` должен быть `/`, а не `/car-chronicles/`.
