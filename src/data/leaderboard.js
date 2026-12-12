// Онлайн-таблица рекордов: конфиг, лимиты и формула очков. Логики здесь нет.
// Бэкенд: Cloud Firestore (проект задаётся в src/config/online.js), база (default), коллекция 'fury_scores'.
// Правила: firestore.rules в корне, публикуются вручную в консоли.

// Firebase config, database id and SDK URL come from src/config/online.js (off by default).
import { ONLINE } from '../config/online.js';
export const FIREBASE_CONFIG = ONLINE.firebase;
export const FIRESTORE_DB_ID = ONLINE.firestoreDbId;
export const COLLECTION = 'fury_scores';
// Кооп: своя таблица. Имя записи — пара ников через PAIR.sep (хост первым), пара с другими никами уникальна.
export const COLLECTION_COOP = 'fury_scores_coop';
export const PAIR = { sep: '+', shown: ' & ' }; // sep — в базе (правила), shown — на экране
// Герой (в коопе пара героев в порядке ников через PAIR.sep) и зона записи. У старых записей полей нет:
// при чтении это fallback (на момент добавления был только лес и, до выбора героев, только героиня).
export const HERO_FIELD = { key: 'hero', re: /^[a-z_]{1,20}(\+[a-z_]{1,20})?$/, fallback: 'heroine' };
export const STAGE_FIELD = { key: 'stage', re: /^[a-z_]{1,20}$/, fallback: 'forest' };
// Режимы таблицы: коллекция и как читать поле name.
export const MODES = { solo: { collection: COLLECTION }, coop: { collection: COLLECTION_COOP } };
// Публичный IP отправителя в документе (ip): при одинаковом IP в таблице остаётся только лучшая запись
// (один человек под разными никами не занимает несколько строк). Берётся с ONLINE.ipLookupUrl (по умолчанию выключено); если не
// удалось за timeoutMs, поле не пишется. Правила допускают его отсутствие.
export const IP_FIELD = { key: 'ip', max: 45, url: ONLINE.ipLookupUrl, timeoutMs: 3000 };
export const SDK_URL = ONLINE.sdkUrl;

// Ник: 3-6 символов [A-Za-z0-9], хранится в верхнем регистре. Зеркалит firestore.rules.
export const NICK = { min: 3, max: 6, re: /^[A-Za-z0-9]+$/, storageKey: 'fury-survivors.nick' };

// Очки забега: floor(time) * perSecond + kills * perKill + coins * perCoin + (victory ? victoryBonus : 0).
// Монеты пока ничего не покупают и дают только очки.
// Убийство и монета ×1.5 (было 1 и 10): после ребаланса врагов меньше, потолок Cursed упал с ~55к до ~45к.
export const SCORE_FORMULA = { perSecond: 10, perKill: 1.5, perCoin: 15, victoryBonus: 5000 };

// Сложность в документе: поле difficulty (id из data/difficulty.js); старые записи без поля читаются как normal.
// Правила (firestore.rules) держат тот же список.
export const DIFFICULTY_FIELD = { key: 'difficulty', values: ['normal', 'cursed', 'hexed', 'abyss'], fallback: 'normal' };

// Допустимые диапазоны полей документа (клиентская проверка; правила держат те же границы).
export const LIMITS = { scoreMax: 9999999, timeMax: 86400, killsMax: 1000000, levelMax: 999 };

export const BOARD = {
  readLimit: 50,        // сколько документов читаем, чтобы набрать 10 разных игроков
  rows: 10,             // строк в таблице
  cooldownMs: 10000,    // пауза между отправками
  timeoutMs: 8000,      // зависший запрос = offline
};
