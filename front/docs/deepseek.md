# DeepSeek — ИИ-советы (архивный черновик)

> **Источник правды:** [ai-insights.md](./ai-insights.md). Там актуальные правила: сервер собирает контекст, проверка JWT, промпт, защита от инъекций, только автомобильная тема, валидация ответа.
>
> Этот файл оставлен как ранний набросок. Модель `deepseek-chat`, сбор контекста на клиенте и пример функции без JWT **не использовать** при реализации.

Интеграция персонализированных советов через **DeepSeek API** и **Supabase Edge Function**. Кратко в [spec.md §2.4](../spec.md#24-ии-советы-deepseek--supabase-edge-function).

---

## Архитектура

```
┌─────────────┐     ┌─────────────────┐     ┌─────────────┐
│   Angular   │────▶│ Supabase Edge   │────▶│  DeepSeek   │
│  AiService  │◀────│  ai-insights    │◀────│    API      │
└─────────────┘     └─────────────────┘     └─────────────┘
                          │
                          ▼
                    кэш 24 ч / dataHash
```

| Правило | Описание |
|---------|----------|
| API-ключ | Только в Edge Function (`DEEPSEEK_API_KEY`), **не** во фронтенде |
| Прокси | `supabase/functions/ai-insights/index.ts` |
| Модель | `deepseek-chat` |
| Ответ | `response_format: { type: 'json_object' }` |

---

## Фронтенд

### Сервис

`src/app/services/ai.service.ts`:

- Собрать `AIRequestContext` из выбранного авто и статистики
- `POST` на Edge Function (через `supabase.functions.invoke('ai-insights', { body })`)
- Распарсить `AIResponse`, присвоить `id` на клиенте
- Кэш в `@capacitor/preferences` или IndexedDB

### Модели

`src/app/models/insight.model.ts` — `AIInsight`, `AIResponse`, `AIRequestContext`, `CachedInsights`.

```typescript
export interface AIRequestContext {
  car: {
    brand: string;
    model: string;
    year: number | null;
    totalMileage: number | null;
  };
  stats: {
    period: 'all' | 'last30days' | 'last90days';
    totalSpent: number;
    avgMonthlySpent: number;
    totalRefuels: number;
    avgFuelPrice: number;
    avgFuelConsumption: number | null;
    lastServiceMileage: number | null;
    serviceInterval: number | null;
    daysSinceLastWash: number | null;
  };
  recentEvents: Array<{
    type: EventTypeName;
    date: string;
    cost: number | null;
    note?: string;
  }>;
}

export interface AIInsight {
  id: string;
  type: 'maintenance' | 'saving' | 'anomaly' | 'forecast' | 'fact';
  priority: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  actionable: boolean;
  actionLink?: string;
}

export interface AIResponse {
  insights: AIInsight[];
  generatedAt: string;
  model: string;
  tokensUsed?: number;
}

export interface CachedInsights {
  insights: AIInsight[];
  cachedAt: string;
  expiresAt: string;
  dataHash: string;
}
```

### Кэш и лимиты

- Кэш **24 часа** или до изменения событий (`dataHash` от агрегатов + id последнего события)
- Не более **5 ручных** запросов в сутки («Обновить советы» + счётчик)
- При ошибке API: заглушка или rule-based fallback (таблица ниже)

### UI

- Горизонтальный скролл карточек на **гараже** и **статистике**
- Иконка по `type`, акцент по `priority === 'high'`
- Dismiss, кнопка «Сделать →» при `actionable` + `actionLink`

---

## Промпт

### System message

```text
Ты — AI-ассистент для автомобильного приложения Car Chronicles.
Анализируешь данные об автомобиле пользователя и даёшь полезные, персонализированные советы на русском языке.
Отвечай ТОЛЬКО валидным JSON без markdown и пояснений вне JSON.
Формат ответа: { "insights": [ ... ] }
Каждый элемент insights:
- type: "maintenance" | "saving" | "anomaly" | "forecast" | "fact"
- priority: "low" | "medium" | "high"
- title: string (до 50 символов)
- description: string (до 150 символов)
- actionable: boolean
- actionLink: string | null (например "/tabs/garage/add-event" или null)
Сгенерируй от 1 до 5 советов. Не выдумывай данные, которых нет в контексте.
```

### User message (шаблон)

Подставляются значения из `AIRequestContext`:

```text
Данные пользователя:

Автомобиль: {brand} {model} ({year})
Общий пробег: {totalMileage} км
Период анализа: {period}

Статистика:
- Всего потрачено: {totalSpent} ₽
- Средние расходы в месяц: {avgMonthlySpent} ₽
- Заправок: {totalRefuels}
- Средняя цена топлива: {avgFuelPrice} ₽/л
- Средний расход: {avgFuelConsumption} л/100км (или "недостаточно данных")
- С последнего ТО: {lastServiceMileage} км (интервал {serviceInterval} км)
- Дней с последней мойки: {daysSinceLastWash}

Последние события:
{formattedRecentEvents}

Верни JSON с полем insights.
```

**Пример `formattedRecentEvents`:**

```text
- 2026-05-28 refuel: 52.3 ₽/л, 45 л, 2400 ₽
- 2026-05-20 service: замена масла, 8500 ₽
- 2026-05-15 wash: автомойка, 600 ₽
```

### Пример ответа

```json
{
  "insights": [
    {
      "type": "maintenance",
      "priority": "high",
      "title": "Скоро потребуется ТО",
      "description": "До следующего ТО осталось около 2000 км. Рекомендуем запланировать визит в сервис.",
      "actionable": true,
      "actionLink": "/tabs/garage/car/{carId}"
    },
    {
      "type": "saving",
      "priority": "medium",
      "title": "Расход топлива выше среднего",
      "description": "Ваш расход (11.2 л/100км) выше типичного для этой модели. Проверьте давление в шинах.",
      "actionable": false,
      "actionLink": null
    }
  ]
}
```

---

## Edge Function

Путь: `supabase/functions/ai-insights/index.ts`

```typescript
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const DEEPSEEK_API_KEY = Deno.env.get('DEEPSEEK_API_KEY');
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

const SYSTEM_PROMPT = `...`; // см. раздел «System message»

function buildUserPrompt(body: {
  carData: AIRequestContext['car'];
  stats: AIRequestContext['stats'];
  recentEvents: AIRequestContext['recentEvents'];
}): string {
  // форматирование полей в текст user message
  return `...`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, content-type',
      },
    });
  }

  try {
    const body = await req.json();
    const userContent = buildUserPrompt(body);

    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return new Response(JSON.stringify({ error: errText }), { status: 502 });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content ?? '{}';
    const parsed = JSON.parse(content);

    return new Response(
      JSON.stringify({
        ...parsed,
        generatedAt: new Date().toISOString(),
        model: 'deepseek-chat',
        tokensUsed: data.usage?.total_tokens,
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 });
  }
});
```

### Деплой и секреты

```bash
supabase secrets set DEEPSEEK_API_KEY=sk-...
supabase functions deploy ai-insights
```

Ключ: [platform.deepseek.com](https://platform.deepseek.com) → API Keys.

---

## Rule-based fallback

Если DeepSeek недоступен — локальные правила (можно в `InsightRulesService`):

| Категория | Условие | Совет |
|-----------|---------|-------|
| Топливо | расход > эталона по модели | Проверить шины и стиль вождения |
| Топливо | цена последней заправки > avg(30д) × 1.2 | Заправка дороже обычного на ~20% |
| ТО | пробег с последнего service > интервала | Пора на ТО, прошло X км |
| ТО | > 12 мес с последнего service | Годовое ТО просрочено |
| Расходы | месяц > avg × 1.3 | Расходы выше обычного |
| Расходы | месяц < avg × 0.7 | Сэкономили X ₽ |
| Мойка | > 30 дней с wash | Давно не мыли |
| Пробег | avg км/день > 100 | Интенсивная эксплуатация |

---

## Сравнение вариантов

| Решение | Бесплатно | Качество | Безопасность ключа |
|---------|-----------|----------|-------------------|
| DeepSeek + Edge Function | ✅ tier | ⭐⭐⭐⭐⭐ | ✅ |
| OpenAI напрямую с фронта | ❌ | ⭐⭐⭐⭐ | ❌ |
| Ollama локально | ✅ | ⭐⭐⭐ | ✅ |
| Только rule-based | ✅ | ⭐⭐ | ✅ |

**Рекомендация:** DeepSeek + Supabase Edge Function.
