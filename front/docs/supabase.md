# Supabase — схема и миграции

Полная настройка БД и Storage для Car Chronicles. Краткая сводка — в [spec.md](../spec.md#справочник).

Выполнять скрипты в **Supabase → SQL Editor** (по порядку). Если политика с таким именем уже есть — удалите дубликат в Dashboard → **Authentication / Storage → Policies**.

---

## 1. Таблицы

### `profiles`

```sql
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz default now()
);
```

> Приложение также читает имя/аватар из `auth.users` metadata; таблица `profiles` — для синхронизации и RLS на данные профиля.

### `cars`

```sql
create table if not exists public.cars (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  brand text not null,
  model text not null,
  year integer,
  vin text,
  image_url text,
  initial_mileage integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
```

### `event_types`

```sql
create table if not exists public.event_types (
  id serial primary key,
  name text not null unique,
  icon text not null,
  created_at timestamptz default now()
);

insert into public.event_types (name, icon) values
  ('refuel', 'flash'),
  ('photo', 'camera'),
  ('wash', 'water'),
  ('service', 'construct'),
  ('expense', 'receipt');
```

### `car_events`

```sql
create table if not exists public.car_events (
  id uuid default gen_random_uuid() primary key,
  car_id uuid references public.cars on delete cascade not null,
  event_type_id integer references public.event_types not null,
  date timestamptz default now() not null,
  odometer integer,
  notes text,
  cost numeric(10, 2),
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
```

**`metadata` по типам события** (ключи в Postgres, snake_case). Фронт мапит их в camelCase: `pricePerLiter`, `imageUrl`, `washType`, `serviceType`, `partsCost`.

| `event_types.name` | Поля в `metadata` |
|--------------------|-------------------|
| `refuel` | `liters`, `price_per_liter`, `full_tank` (bool, нет ключа = полный бак), `missed_fill_up` (bool, нет ключа = пропуска не было) |
| `photo` | `image_url` |
| `wash` | `wash_type` (`self` \| `automatic`), опц. `image_url` |
| `service` | `service_type`, опц. `parts_cost`, опц. `image_url` |
| `expense` | `category` (`insurance` \| `tax` \| `parking` \| `fine` \| `tires` \| `other`) |

> В живой БД у `event_types.name` нет unique-констрейнта; `on conflict (name)` не использовать, повторный insert даст дубликат.

### `ai_insight_cache`

Кэш ответа ИИ-советов на 24 часа. Пишет только Edge Function `ai-insights` (service role). Клиент может читать свои строки.

```sql
create table if not exists public.ai_insight_cache (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  car_id uuid references public.cars on delete cascade not null,
  cache_key text not null,
  payload jsonb not null,
  created_at timestamptz default now() not null,
  unique (user_id, cache_key)
);

create index if not exists ai_insight_cache_user_id_idx
  on public.ai_insight_cache (user_id);
```

`cache_key` собирает функция: авто + период + валюта + единицы + отпечаток журнала.

### `car_reminders`

Сроки автомобиля: работа или документ, дата и/или пробег, повтор. Пробег в километрах. Удаление авто удаляет сроки каскадом.

```sql
create table if not exists public.car_reminders (
  id uuid default gen_random_uuid() primary key,
  car_id uuid references public.cars on delete cascade not null,
  title text not null,
  kind text not null,
  due_date date,
  due_odometer integer,
  repeat_months integer,
  repeat_km integer,
  last_completed_at timestamptz,
  last_completed_odometer integer,
  is_active boolean not null default true,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint car_reminders_title_not_blank check (char_length(trim(title)) > 0),
  constraint car_reminders_kind_check check (kind in ('work', 'document')),
  constraint car_reminders_due_present check (due_date is not null or due_odometer is not null),
  constraint car_reminders_due_odometer_nonnegative check (due_odometer is null or due_odometer >= 0),
  constraint car_reminders_repeat_months_positive check (repeat_months is null or repeat_months > 0),
  constraint car_reminders_repeat_km_positive check (repeat_km is null or repeat_km > 0),
  constraint car_reminders_repeat_months_needs_date check (repeat_months is null or due_date is not null),
  constraint car_reminders_repeat_km_needs_odometer check (repeat_km is null or due_odometer is not null),
  constraint car_reminders_last_completed_odometer_nonnegative check (
    last_completed_odometer is null or last_completed_odometer >= 0
  )
);

create index if not exists car_reminders_car_id_idx
  on public.car_reminders (car_id);
```

### `ai_insight_usage`

Счётчик ручных обновлений советов за календарные сутки UTC. Не больше 5. Пишет только функция.

```sql
create table if not exists public.ai_insight_usage (
  user_id uuid references auth.users on delete cascade not null,
  usage_date date not null,
  manual_count integer not null default 0,
  primary key (user_id, usage_date),
  constraint ai_insight_usage_manual_count_nonnegative check (manual_count >= 0)
);
```

---

## 2. RLS

```sql
alter table public.profiles enable row level security;
alter table public.cars enable row level security;
alter table public.event_types enable row level security;
alter table public.car_events enable row level security;
alter table public.car_reminders enable row level security;
alter table public.ai_insight_cache enable row level security;
alter table public.ai_insight_usage enable row level security;

-- profiles
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- cars
create policy "Users can view own cars"
  on public.cars for select
  using (auth.uid() = user_id);

create policy "Users can insert own cars"
  on public.cars for insert
  with check (auth.uid() = user_id);

create policy "Users can update own cars"
  on public.cars for update
  using (auth.uid() = user_id);

create policy "Users can delete own cars"
  on public.cars for delete
  using (auth.uid() = user_id);

-- event_types: справочник, только чтение для вошедшего пользователя
create policy "Authenticated users can read event types"
  on public.event_types for select
  to authenticated
  using (true);

-- car_events
create policy "Users can view own car events"
  on public.car_events for select
  using (auth.uid() in (select user_id from public.cars where id = car_id));

create policy "Users can insert own car events"
  on public.car_events for insert
  with check (auth.uid() in (select user_id from public.cars where id = car_id));

create policy "Users can update own car events"
  on public.car_events for update
  using (auth.uid() in (select user_id from public.cars where id = car_id));

create policy "Users can delete own car events"
  on public.car_events for delete
  using (auth.uid() in (select user_id from public.cars where id = car_id));

-- car_reminders
create policy "Users can view own car reminders"
  on public.car_reminders for select
  using (auth.uid() in (select user_id from public.cars where id = car_id));

create policy "Users can insert own car reminders"
  on public.car_reminders for insert
  with check (auth.uid() in (select user_id from public.cars where id = car_id));

create policy "Users can update own car reminders"
  on public.car_reminders for update
  using (auth.uid() in (select user_id from public.cars where id = car_id));

create policy "Users can delete own car reminders"
  on public.car_reminders for delete
  using (auth.uid() in (select user_id from public.cars where id = car_id));

-- ai_insight_cache: клиент только читает свои строки
create policy "Users can view own insight cache"
  on public.ai_insight_cache for select
  using (auth.uid() = user_id);

-- ai_insight_usage: клиент только читает свои строки
create policy "Users can view own insight usage"
  on public.ai_insight_usage for select
  using (auth.uid() = user_id);
```

---

## 3. Storage

### Бакеты

| ID | Назначение | Путь в коде | Public |
|----|------------|-------------|--------|
| `avatars` | Аватар пользователя | `{userId}/{uuid}.{ext}` | да |
| `car-photos` | Фото автомобиля | `{userId}/{uuid}.{ext}` | да |
| `events` | Фото событий / мойки | `{carId}/{uuid}.{ext}` | да |

Создать: **Storage → Buckets → New bucket** → имя из таблицы, **Public bucket** включён.

### Политики на `storage.objects`

Политики из UI бакета иногда **не** применяются к `storage.objects`. Создавать в **Storage → Policies → Schema → storage.objects**.

Публичный бакет отдаёт файл по прямой ссылке. Запись, изменение и удаление — только вошедшему пользователю и только в своей папке. Политики для `anon` не создавать: иначе любой с anon-ключом сможет загружать файлы.

Если старые политики INSERT для `anon` уже есть, сначала удалить их в Storage → Policies.

```sql
-- avatars: {userId}/...
create policy "Avatars select own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Avatars insert own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Avatars update own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Avatars delete own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- car-photos: {userId}/...
create policy "Car photos select own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'car-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Car photos insert own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'car-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Car photos update own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'car-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'car-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "Car photos delete own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'car-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- events: {carId}/...
create policy "Events photos select own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'events'
    and (storage.foldername(name))[1] in (
      select id::text from public.cars where user_id = (select auth.uid())
    )
  );

create policy "Events photos insert own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'events'
    and (storage.foldername(name))[1] in (
      select id::text from public.cars where user_id = (select auth.uid())
    )
  );

create policy "Events photos update own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'events'
    and (storage.foldername(name))[1] in (
      select id::text from public.cars where user_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'events'
    and (storage.foldername(name))[1] in (
      select id::text from public.cars where user_id = (select auth.uid())
    )
  );

create policy "Events photos delete own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'events'
    and (storage.foldername(name))[1] in (
      select id::text from public.cars where user_id = (select auth.uid())
    )
  );
```

**Upsert:** аватар пишется с `upsert: true`, поэтому для `avatars` нужны SELECT и UPDATE. Остальные загрузки в `StorageService` идут с `upsert: false`.

---

## 4. Чеклисты (типичные ошибки)

### API-ключ

В `front/.env` — **anon (public)** ключ: **Project Settings → API → anon key**. Не подставлять service role и другие ключи. `environment.ts` собирается скриптом `npm run set-env` и в git не хранится.

### 403 при загрузке в `car-photos`

1. Бакет `car-photos` существует, Public.
2. Политика INSERT на `storage.objects` для `authenticated` и своей папки `{userId}/`.
3. В коде `upsert: false` (или добавить SELECT/UPDATE политики).
4. Проверка: добавить авто с фото → файл в бакете, `cars.image_url` заполнен.

### 403 при загрузке в `events`

1. Бакет `events`, Public.
2. Политика INSERT для `authenticated` и папки своего `carId`.
3. Проверка: событие «Фото» или «Мойка» с фото → `{car_id}/{uuid}.ext`, `metadata.image_url`.

### 403 при загрузке в `avatars`

1. Бакет `avatars`, политики SELECT/INSERT/UPDATE/DELETE для своей папки. Аватар пишется с `upsert: true`.
2. Проверка: смена аватара в профиле.

---

## 5. Edge Functions

### `delete-account`

Удаляет аккаунт текущего пользователя. Клиент вызывает `supabase.functions.invoke('delete-account')` с JWT сессии. Service role во фронт не попадает: внутри функции он уже есть в `SUPABASE_SERVICE_ROLE_KEY`.

Порядок:

1. Проверить пользователя по заголовку `Authorization`. Без сессии — 401, данные не трогать.
2. Найти автомобили `cars.user_id`.
3. Удалить файлы `avatars/{userId}/`, `car-photos/{userId}/`, `events/{carId}/`. Папка читается с начала после каждой порции удаления, пока файлы не закончатся.
4. Удалить строки `cars` этого пользователя (события и сроки уходят каскадом) и строку `profiles`, если она есть.
5. Удалить пользователя Auth без мягкого удаления (`deleteUser(id, false)`).

Исходник: `supabase/functions/delete-account/index.ts`. Деплой: `supabase functions deploy delete-account`.

### `ai-insights`

Советы по журналу автомобиля. Подробности промпта и защиты: [ai-insights.md](./ai-insights.md). Секрет `DEEPSEEK_API_KEY` — в **Edge Functions → Secrets**, не в репозитории. Без секрета функция отдаёт советы по правилам, без вызова DeepSeek.

Клиент вызывает `supabase.functions.invoke('ai-insights', { body })` с JWT. Тело: `carId`, `period`, даты для `custom`, `currency`, `distanceUnit`, `forceRefresh`. Промпт и журнал клиент не передаёт.

Порядок:

1. Только POST. Проверить пользователя по `Authorization`. Без сессии — 401.
2. Прочитать авто текущего пользователя. Чужой или отсутствующий `carId` — 404.
3. Прочитать события этого авто, посчитать агрегаты, санитизировать текст.
4. Если кэш свежий и нет `forceRefresh` — вернуть кэш.
5. Если `forceRefresh` и за сутки уже 5 ручных обновлений — 429 и fallback.
6. Вызвать DeepSeek при наличии ключа, проверить JSON, иначе fallback.
7. Записать кэш. Вернуть `{ insights, source, refusal, remainingManualRefreshes }`.

Исходник: `supabase/functions/ai-insights/index.ts`. Деплой: `supabase functions deploy ai-insights`.

---

## 6. Триггер профиля (опционально)

Создание строки в `profiles` при регистрации:

```sql
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
```
