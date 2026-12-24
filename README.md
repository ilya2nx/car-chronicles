# Car Chronicles

PWA для цифровой истории автомобиля: гараж, события, статистика и советы.

Бета: [https://ilya2nx.github.io/car-chronicles/](https://ilya2nx.github.io/car-chronicles/). Выкладка описана в [front/docs/deploy.md](front/docs/deploy.md).

Рабочий репозиторий — публичный [ilya2nx/car-chronicles](https://github.com/ilya2nx/car-chronicles). Разработка идёт в ветке `dev`, на GitHub Pages выкладывается только `main`. Архив с полной историей остаётся приватным: [ilya2nx/car-chronicles-private](https://github.com/ilya2nx/car-chronicles-private).

## Локальный запуск

Нужны Node.js 22.12+ и проект Supabase.

```bash
cd front
copy .env.example .env
```

В `.env` указать `SUPABASE_URL` и `SUPABASE_ANON_KEY` (anon / public key). Файл `.env` в git не попадает.

```bash
npm install
npm start
```

`npm start`, `npm run build` и `npm test` сами собирают `src/environments/environment.ts` и `environment.prod.ts` из `.env` или из переменных `SUPABASE_URL` и `SUPABASE_ANON_KEY`.

Service role, пароль базы и `DEEPSEEK_API_KEY` во фронт и в репозиторий не класть.

Схема БД, RLS и Storage: [front/docs/supabase.md](front/docs/supabase.md).
