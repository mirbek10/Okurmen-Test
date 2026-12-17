import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse } from "axios";

// Кеш ответов на стороне сайта.
//  • Повторное открытие страницы берёт данные отсюда, а не с сервера.
//  • Одинаковые запросы, отправленные одновременно, превращаются в один.
//  • Любое изменение (POST/PUT/PATCH/DELETE) сбрасывает кеш, поэтому после
//    сохранения всегда приходят новые данные.
//  • Вход и выход из аккаунта очищают кеш: чужие данные не останутся.
//
// Обойти кеш: axiosUser.get(url, { fresh: true }).
//
// В списке только то, что не меняется каждую секунду. Намеренно не кешируются:
//  • questions/practice — сервер каждый раз выбирает 20 случайных вопросов;
//  • вопросы официального теста, статусы тестов, мониторинг, заявки.

const SECOND = 1000;
const MINUTE = 60 * SECOND;

type Rule = { path: RegExp; ttl: number; persist?: boolean };

const RULES: Rule[] = [
  // Список тем одинаков для всех — храним и между посещениями сайта.
  { path: /^questions\/getCategory$/, ttl: 10 * MINUTE, persist: true },
  { path: /^questions$/, ttl: 2 * MINUTE },
  { path: /^users(\/top)?$/, ttl: MINUTE },
  { path: /^teachers\/available$/, ttl: 10 * MINUTE },
  { path: /^teachers\/get$/, ttl: 5 * MINUTE },
  { path: /^teachers\/leaderboard$/, ttl: 2 * MINUTE },
  { path: /^teacher\/tests$/, ttl: 15 * SECOND },
  { path: /^teacher\/results$/, ttl: MINUTE },
  { path: /^admin\/users$/, ttl: MINUTE },
  { path: /^admin\/results$/, ttl: 30 * SECOND },
];

// Эти запросы ничего не меняют в данных, которые мы кешируем.
const NEUTRAL_MUTATIONS = /^(questions\/practice\/check|test\/(answer|join)|admin\/(preview|start|login|refresh|pending-auth.*)|auth\/(login|register|refresh|forgot-password|registration-admin-login))$/;

const MAX_ENTRIES = 80;
const STORAGE_PREFIX = "okurmen-cache:";

type Entry = { data: unknown; savedAt: number };

declare module "axios" {
  export interface AxiosRequestConfig {
    /** Взять данные с сервера, даже если они есть в кеше. */
    fresh?: boolean;
  }
}

const memory = new Map<string, Entry>();
const inFlight = new Map<string, Promise<AxiosResponse>>();
// Растёт при каждой очистке: ответ, начатый до неё, в кеш уже не попадёт.
let generation = 0;

const toPath = (url = "") => url.split("?")[0].replace(/^\/+|\/+$/g, "");

function toQuery(url: string, params: unknown) {
  const query = new URLSearchParams(url.split("?")[1] || "");
  for (const [key, value] of Object.entries((params as Record<string, unknown>) || {})) {
    if (value !== undefined && value !== null) query.set(key, String(value));
  }
  query.sort();
  return query;
}

function describe(scope: string, url: string, config?: AxiosRequestConfig) {
  const path = toPath(url);
  const rule = RULES.find((item) => item.path.test(path));
  if (!rule) return null;
  const query = toQuery(url, config?.params);
  return { rule, key: `${scope}:${path}?${query}` };
}

function readEntry(key: string, persist?: boolean): Entry | null {
  const entry = memory.get(key);
  if (entry) return entry;
  if (!persist) return null;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_PREFIX + key) || "null");
    if (!stored || typeof stored.savedAt !== "number") return null;
    memory.set(key, stored);
    return stored;
  } catch {
    return null;
  }
}

function writeEntry(key: string, data: unknown, persist?: boolean) {
  const entry = { data, savedAt: Date.now() };
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value as string);
  if (!persist) return;
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Хранилище переполнено или запрещено — хватит кеша в памяти.
  }
}

const isFresh = (entry: Entry, ttl: number) => {
  const age = Date.now() - entry.savedAt;
  return age >= 0 && age < ttl;
};

// Копия, чтобы страница не могла случайно изменить данные в кеше.
const asResponse = (data: unknown) =>
  ({ data: structuredClone(data), status: 200, statusText: "OK", headers: {}, config: {} }) as AxiosResponse;

/** Последние известные данные, даже устаревшие: показать сразу, пока идёт запрос. */
export function peekCache<T = unknown>(scope: string, url: string): T | null {
  const target = describe(scope, url);
  const entry = target && readEntry(target.key, target.rule.persist);
  return entry ? (structuredClone(entry.data) as T) : null;
}

export function clearCache() {
  generation += 1;
  memory.clear();
  inFlight.clear();
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(STORAGE_PREFIX))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // localStorage недоступен — чистить нечего.
  }
}

export function attachCache(instance: AxiosInstance, scope: string) {
  const request = instance.get.bind(instance) as (url: string, config?: AxiosRequestConfig) => Promise<AxiosResponse>;

  instance.get = (async (url: string, config: AxiosRequestConfig = {}) => {
    const { fresh, signal, ...rest } = config;
    const target = describe(scope, url, config);
    if (!target) return request(url, { ...rest, signal });

    const { key, rule } = target;
    if (!fresh) {
      const entry = readEntry(key, rule.persist);
      if (entry && isFresh(entry, rule.ttl)) return asResponse(entry.data);
    }

    // signal не передаём: отмена одной страницей не должна сорвать запрос другой.
    let shared = fresh ? undefined : inFlight.get(key);
    if (!shared) {
      const startedAt = generation;
      shared = request(url, rest)
        .then((response) => {
          if (startedAt === generation) writeEntry(key, response.data, rule.persist);
          return response;
        })
        .finally(() => {
          if (inFlight.get(key) === shared) inFlight.delete(key);
        });
      inFlight.set(key, shared);
    }

    const response = await shared;
    if (signal?.aborted) throw new axios.CanceledError();
    return { ...response, data: structuredClone(response.data) };
  }) as AxiosInstance["get"];

  instance.interceptors.response.use((response) => {
    const method = (response.config.method || "get").toLowerCase();
    if (method !== "get" && !NEUTRAL_MUTATIONS.test(toPath(response.config.url))) clearCache();
    return response;
  });

  return instance;
}
