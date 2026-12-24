# Выкладка на GitHub Pages

Бета открыта как статический Angular/Ionic PWA на GitHub Pages.

Адрес: `https://ilya2nx.github.io/car-chronicles/`.

Рабочий репозиторий: `https://github.com/ilya2nx/car-chronicles`, ветка `main`. Старый репозиторий с историей остаётся приватным: `https://github.com/ilya2nx/car-chronicles-private`.

## Как выкладывается

Workflow `.github/workflows/github-pages.yml` запускается при push в `main` или `dev` и вручную из Actions. В публичном репозитории рабочая ветка — `main`.

1. Собирает `front` командой `npm run build -- --base-href /car-chronicles/`.
2. Берёт `SUPABASE_URL` и `SUPABASE_ANON_KEY` из secrets репозитория.
3. Копирует `index.html` в `404.html`, чтобы маршруты SPA открывались напрямую.
4. Публикует `front/www` через GitHub Pages.

Локальный `ng serve` остаётся на `/`.

## После смены адреса

В Supabase: Authentication → URL Configuration добавить `https://ilya2nx.github.io/car-chronicles/` в Site URL и Redirect URLs.

## Timeweb

Платный хостинг Timeweb можно подключить позже. Для него `base href` должен быть `/`, а не `/car-chronicles/`.
