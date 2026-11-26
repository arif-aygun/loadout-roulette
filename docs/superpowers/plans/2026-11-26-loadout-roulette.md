# loadout-roulette Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seed'e bağlı, paylaşılabilir linkli, çift dilli (TR/EN), takım ve uyumlu-rol destekli bir loadout roulette statik sitesi (ilk oyun: THE FINALS).

**Architecture:** Oyun-bağımsız saf `src/core` modülü (PRNG, şema, rol dağıtımı, roll, URL) DOM bilmez ve sadece id döndürür; ileride Discord botu aynı modülü Node'da kullanır. `src/ui` core'u çağırır, metinleri dile göre seçer. Oyun verisi `data/games/<id>.json`, zod ile doğrulanır.

**Tech Stack:** Vite (vanilla-ts şablonu), TypeScript strict, zod, vitest (+ jsdom UI testleri için).

**Spec:** `docs/superpowers/specs/2026-11-26-loadout-roulette-design.md`

## Global Constraints

- `Math.random` core'da yasak. Tüm rastgelelik `createRng` üzerinden; sadece yeni seed üretimi `crypto.getRandomValues` kullanır.
- PRNG yalnız 32-bit tamsayı aritmetiği (`Math.imul`, `>>>`) kullanır; tarayıcı ve Node aynı sonucu vermeli.
- Seed: 6 karakter, `[0-9a-z]`.
- Takım boyutu: 1–5 tamsayı. Zorluk: `chill` | `spicy` | `cursed`.
- Takım akışı: `createRng(seed + ":team")`. Oyuncu akışı: `createRng(seed + ":p" + i + ":" + rerolls[i])` (i 0 tabanlı).
- Core koduna oyun-özel string (ör. `"heavy"`, `"weapon"`) yazılmaz.
- Çevrilebilir metinler `{ tr: string, en: string }`, ikisi de zorunlu; silah/gadget/class adları düz string.
- Dil URL'ye yazılmaz; `localStorage` anahtarı `lr-lang`.
- Gerçek oyun verisi ezberden yazılmaz (Task 8); testler `tests/fixtures/test-game.json` kullanır.
- Core helper'ları girdileri mutasyona uğratmaz (yeni dizi döndürür).
- Dosyalar < 400 satır, fonksiyonlar < 50 satır.

## Review Focus

1. Elle düzenlenmiş link: `r` dizisi takım boyutundan uzun/kısa, negatif ya da sayı değil → boyuta göre kırpılır/0 ile doldurulur, hata yok (Task 6).
2. `size=1&synergy=1` → uyum yok sayılır, rol `null` (Task 5, Task 6).
3. `s` parametresi mevcut sezonla uyuşmuyor → sonuç yine gösterilir + uyarı (Task 9).
4. Clipboard API yok/izin reddedildi (http, eski tarayıcı) → link görünür bir alanda seçili gösterilir, hata fırlatmaz (Task 9).
5. `localStorage` erişimi exception atıyor (gizli mod, engelli depolama) → dil tespiti tarayıcı diline düşer, uygulama açılır (Task 7).

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, index.html, .gitignore
data/games/the-finals.json          # Task 8
scripts/validate-data.ts            # Task 3
src/core/rng.ts                     # Task 2
src/core/schema.ts                  # Task 3
src/core/roles.ts                   # Task 4
src/core/roll.ts                    # Task 5
src/core/url.ts                     # Task 6
src/core/index.ts                   # public API re-export (Task 6)
src/ui/i18n/{tr,en,index}.ts        # Task 7
src/ui/{render,app}.ts, src/main.ts, src/style.css   # Task 9
tests/fixtures/test-game.json       # Task 3
tests/*.test.ts
```

---

### Task 1: Proje iskeleti

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/main.ts`, `tests/smoke.test.ts`

- [ ] **Step 1:** `git init`; `npm create vite@latest . -- --template vanilla-ts` (mevcut `docs/`, `.claudeignore` korunur); şablon demo dosyalarını (`counter.ts`, logo svg'leri) sil.
- [ ] **Step 2:** `npm i zod` ve `npm i -D vitest jsdom tsx @vitest/coverage-v8`.
- [ ] **Step 3:** `tsconfig.json`'da `"strict": true`, `"noUncheckedIndexedAccess": true`, `"resolveJsonModule": true`. `vite.config.ts`'te `base: "./"` (GitHub Pages alt yolu için) ve `test: { environment: "node" }`.
- [ ] **Step 4:** `package.json` scripts: `"test": "vitest run"`, `"coverage": "vitest run --coverage"`, `"validate": "tsx scripts/validate-data.ts"` (script Task 3'te gelir), `"build": "tsc && vite build"`.
- [ ] **Step 5:** `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test` → PASS. `npm run build` → başarılı.
- [ ] **Step 6:** `.gitignore`: `node_modules`, `dist`, `coverage`. Commit: `chore: scaffold vite + typescript project`.

---

### Task 2: Deterministik PRNG

**Files:**
- Create: `src/core/rng.ts`, `tests/rng.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Rng {
    next(): number;                         // [0, 1)
    int(maxExclusive: number): number;      // 0..max-1
    pick<T>(arr: readonly T[]): T;          // boş dizide throw
    shuffle<T>(arr: readonly T[]): T[];     // yeni dizi, Fisher–Yates
    sample<T>(arr: readonly T[], n: number): T[]; // tekrarsız; n > length ise throw
  }
  export function createRng(seed: string): Rng;
  export function newSeed(): string;        // 6 karakter [0-9a-z], crypto.getRandomValues
  export const SEED_PATTERN: RegExp;        // /^[0-9a-z]{6}$/
  ```

- [ ] **Step 1: Testleri yaz** (`tests/rng.test.ts`):
  - `same seed gives same sequence`: `createRng("abc123")`'den 20 `next()` iki kez → eşit.
  - `different seeds diverge`: `"abc123"` ve `"abc124"` ilk 5 değer eşit değil.
  - `golden sequence`: `createRng("8f3a2k").int(1000)` ilk 5 değeri sabit bir diziye eşit (ilk çalıştırmada değerleri al ve teste yaz; amaç ileride algoritma sessizce değişmesin).
  - `int stays in range`: 10 000 çağrıda `0 <= x < 7`, hepsi tamsayı.
  - `shuffle does not mutate and is a permutation`: girdi dizisi değişmez; sıralı çıktı = sıralı girdi.
  - `sample returns n distinct`: `sample([1..10], 3)` → uzunluk 3, `new Set` boyutu 3.
  - `sample throws when n > length`, `pick throws on empty`.
  - `newSeed matches SEED_PATTERN` (100 kez).
- [ ] **Step 2:** `npx vitest run tests/rng.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `src/core/rng.ts`'i yaz. Hash: **cyrb128** (string → 4×uint32), üreteç: **sfc32**. `int` = `Math.floor(next() * max)`. `newSeed`: `crypto.getRandomValues(new Uint32Array(6))`, her biri `% 36` → base36 karakter.
- [ ] **Step 4:** Testi çalıştır → golden değerleri doldur → PASS.
- [ ] **Step 5:** Commit: `feat: add seeded deterministic rng`.

---

### Task 3: Veri şeması + doğrulama scripti

**Files:**
- Create: `src/core/schema.ts`, `scripts/validate-data.ts`, `tests/fixtures/test-game.json`, `tests/schema.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Lang = "tr" | "en";
  export type LocalizedText = { tr: string; en: string };
  export type Difficulty = "chill" | "spicy" | "cursed";
  export interface Item { id: string; name: string; roles: string[]; modes: string[] } // roles/modes varsayılan []
  export interface Slot { id: string; name: LocalizedText; count: number }            // count >= 1
  export interface GameClass { id: string; name: string; items: Record<string, Item[]> }
  export interface Role { id: string; name: LocalizedText }
  export interface Challenge { id: string; text: LocalizedText; tier: "spicy" | "cursed" }
  export interface Game {
    id: string; name: string; season: string;
    roles: Role[]; slots: Slot[]; classes: GameClass[]; challenges: Challenge[];
    compositions: Record<string, string[][]>;   // anahtar "2".."5", varsayılan {}
  }
  export const GameSchema: z.ZodType<Game>;
  export function parseGame(json: unknown): Game; // geçersizse okunaklı mesajla throw
  ```

- [ ] **Step 1: Fixture yaz** `tests/fixtures/test-game.json`: id `test-game`, season `T1`; roller `support`, `frontline`, `flanker`, `sniper`; slotlar `weapon`(1), `spec`(1), `gadget`(3); 3 class (`light`, `medium`, `heavy`), her class her slotta yeterli öğe (gadget ≥ 5), roller karışık dağıtılmış; `sniper` sadece `light` class'ta var; en az 4 `spicy`, 3 `cursed` meydan okuma; `compositions: { "3": [["support","frontline","flanker"]] }`. Tüm id'ler ve isimler açıkça sahte (ör. `"Test Rifle"`).
- [ ] **Step 2: Testleri yaz** (`tests/schema.test.ts`):
  - `fixture parses`.
  - Fixture'ın kopyası üzerinde tek bir bozulmayla `parseGame` throw eder: (a) öğe bilinmeyen rol `"tank"` içeriyor, (b) `compositions["3"]` içinde bilinmeyen rol, (c) `compositions["3"]` içinde 2 elemanlı şablon (anahtar ≠ uzunluk), (d) bir class'ın `gadget` listesinde 2 öğe (count 3), (e) bir class'ta `items` slot listesinde olmayan anahtar içeriyor ya da bir slot eksik, (f) bir meydan okumada `en` eksik, (g) hiç `cursed` meydan okuma yok, (h) aynı class içinde aynı slotta tekrar eden öğe id'si, (i) `spicy` tier sayısı 0.
  - `roles/modes default to []` ve `compositions default to {}`.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** `schema.ts`'i zod ile yaz; çapraz kontroller `superRefine` ile, hata mesajı yolu içersin (ör. `classes[heavy].items.gadget: 2 items < count 3`).
- [ ] **Step 5:** `scripts/validate-data.ts`: `data/games/*.json` dosyalarını okur, her birini `parseGame` ile doğrular, dosya adı = `game.id` kontrol eder, oyun id'leri benzersiz; hata varsa mesaj basıp `process.exit(1)`. Klasör boşsa uyarı basar, 0 ile çıkar. `package.json`'a `"prebuild": "npm run validate"` ekle.
- [ ] **Step 6:** Run tests → PASS. Commit: `feat: add game data schema and validator`.

---

### Task 4: Uyumlu takım rol dağıtımı

**Files:**
- Create: `src/core/roles.ts`, `tests/roles.test.ts`

**Interfaces:**
- Consumes: `Rng`, `Game`.
- Produces: `export function assignRoles(game: Game, size: number, rng: Rng): string[]` — uzunluk `size`, her eleman bir rol id'si.

Algoritma:
1. `game.compositions[String(size)]` varsa ve boş değilse: `rng.pick` ile bir şablon, `rng.shuffle` ile oyunculara dağıt.
2. Yoksa: `rng.shuffle(game.roles)` sırasıyla döngüsel doldur (`shuffled[i % roles.length]`). Böylece hiçbir rol, başka bir rolden 1'den fazla kez daha çok gelmez.

- [ ] **Step 1: Testler:**
  - `uses composition when present`: size 3 fixture → sıralı sonuç `["flanker","frontline","support"]`.
  - `balanced fallback for size 5`: 4 rol, 5 oyuncu → her rol en az 1, en fazla 2 kez.
  - `size 2 without composition` → 2 farklı rol.
  - `deterministic`: aynı seed'li iki rng → eşit sonuç.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Uygula. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: add synergy role assignment`.

---

### Task 5: Oyuncu ve takım roll'u

**Files:**
- Create: `src/core/roll.ts`, `tests/roll.test.ts`

**Interfaces:**
- Consumes: `createRng`, `assignRoles`, `Game`, `Difficulty`.
- Produces:
  ```ts
  export interface RollSettings {
    gameId: string; seed: string; size: number; synergy: boolean;
    difficulty: Difficulty; rerolls: number[];      // uzunluk = size
  }
  export interface PlayerLoadout {
    index: number;                         // 0 tabanlı
    role: string | null;                   // uyum kapalı veya size 1 → null
    classId: string;
    slots: Record<string, string[]>;       // slot id → öğe id'leri (uzunluk = slot.count)
    challenges: string[];                  // chill 0, spicy 1, cursed 2
  }
  export function rollPlayer(game: Game, role: string | null, difficulty: Difficulty, rng: Rng, index: number): PlayerLoadout;
  export function rollTeam(game: Game, s: RollSettings): PlayerLoadout[];
  ```

Kurallar (spec 8.5, 8.6):
- `rollTeam`: `synergy && size > 1` ise `assignRoles(game, size, createRng(seed+":team"))`, değilse hepsi `null`. Oyuncu i: `rollPlayer(game, roles[i], difficulty, createRng(seed+":p"+i+":"+rerolls[i]), i)`.
- Class: rol varsa, herhangi bir slotunda o rolü taşıyan öğesi olan class'lar arasından; hiçbiri yoksa tüm class'lar.
- Slot (tanım sırasıyla): rol yok → `sample(all, count)`. Rol var → `rolePool` = role uyan öğeler; boşsa `sample(all, count)`; değilse ilk öğe `pick(rolePool)`, kalan `count-1` öğe, seçilen hariç `all`'dan `sample`.
- Meydan okuma: chill → `[]`; spicy → `spicy` tier'dan 1; cursed → `cursed` tier'dan 1 + seçilen hariç tüm listeden 1.

- [ ] **Step 1: Testler** (fixture ile):
  - `same settings → deep equal team`.
  - `every slot item belongs to chosen class and slot`; `gadgets distinct`; `slot lengths equal count`.
  - `synergy roles follow composition` (size 3) ve `each player has at least one item with their role in some slot` (fixture'da her rol için en az bir uygun class var).
  - `sniper role always gets light class` (fixture'da sniper sadece light'ta; size 5 + synergy'li 50 farklı seed'de, sniper rolündeki her oyuncu `classId === "light"`).
  - `synergy off → all roles null`; `size 1 + synergy true → role null`.
  - `difficulty counts`: chill 0, spicy 1 (tier spicy), cursed 2 farklı ve en az biri cursed tier.
  - `reroll changes only that player`: `rerolls [0,0,0]` vs `[0,1,0]` → oyuncu 0 ve 2 eşit, oyuncu 1 farklı (birkaç seed dene; en az birinde farklı olmalı), uyumlu modda oyuncu 1'in rolü aynı.
  - `does not mutate game`: roll öncesi/sonrası `structuredClone` karşılaştırması.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Uygula. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: add player and team rolling`.

---

### Task 6: URL ayarları + core public API

**Files:**
- Create: `src/core/url.ts`, `src/core/index.ts`, `tests/url.test.ts`

**Interfaces:**
- Consumes: `RollSettings`, `Difficulty`, `SEED_PATTERN`, `newSeed`.
- Produces:
  ```ts
  export interface ParsedLink { settings: RollSettings; linkSeason: string | null; hadSeed: boolean }
  export function parseSettings(search: string, gameIds: readonly string[]): ParsedLink;
  export function serializeSettings(s: RollSettings, season: string): string; // "?seed=...&..." 
  ```
  `src/core/index.ts` core'daki tüm public tip ve fonksiyonları re-export eder.

Parametreler: `seed`, `size`, `synergy` (`1`/`0`), `diff`, `game`, `s`, `r` (noktayla ayrılmış).
Varsayılanlar: seed geçersiz/yok → `newSeed()` ve `hadSeed=false`; size → 1 (tamsayı 1–5 değilse); synergy → false (size 1 ise her zaman false); diff → `chill`; game → `gameIds[0]`; r → hepsi 0, `size` uzunluğuna kırp/0 ile doldur, negatif/NaN/ondalık → 0.
Serialize: sabit sıra `seed,size,synergy,diff,game,s,r`; `r` tümü 0 ise yazılmaz; `synergy` false ise yazılmaz.

- [ ] **Step 1: Testler:**
  - `round trip`: `parseSettings(serializeSettings(x, "T1"))` → `x` ve `linkSeason === "T1"`.
  - `spec example`: `?seed=8f3a2k&size=3&synergy=1&diff=spicy&game=test-game&s=S9&r=0.2.0` → beklenen alanlar.
  - `defaults on garbage`: `?size=9&diff=hard&seed=XYZ!&game=nope` → size 1, chill, rastgele geçerli seed, `hadSeed=false`, game ilk id.
  - `r normalization` (Review Focus 1): size 3 için `r=5` → `[5,0,0]`; `r=1.2.3.4.5` → `[1,2,3]`; `r=-1.x.2` → `[0,0,2]`; `r=1e3.0.0` → `[0,0,0]` (sadece `^\d+$` kabul).
  - `size 1 ignores synergy` (Review Focus 2).
  - `omits r when all zero` ve `omits synergy when false`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Uygula. **Step 4:** Run → PASS.
- [ ] **Step 5:** `npm run coverage` → `src/core` satır kapsamı ≥ %80.
- [ ] **Step 6:** Commit: `feat: add url settings parsing and core api`.

---

### Task 7: Çift dil (i18n)

**Files:**
- Create: `src/ui/i18n/tr.ts`, `src/ui/i18n/en.ts`, `src/ui/i18n/index.ts`, `tests/i18n.test.ts`

**Interfaces:**
- Consumes: `Lang`, `LocalizedText`.
- Produces:
  ```ts
  // tr.ts: export const tr = { ... } as const;  en.ts: export const en: Record<keyof typeof tr, string>
  export type MessageKey = keyof typeof tr;
  export function t(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string; // "{n}" yer tutucuları
  export function loc(lang: Lang, text: LocalizedText): string;
  export function detectLang(storage: Pick<Storage, "getItem"> | null, navigatorLang: string | undefined): Lang;
  export function saveLang(storage: Pick<Storage, "setItem"> | null, lang: Lang): void; // throw etmez
  export const LANG_STORAGE_KEY = "lr-lang";
  ```

Anahtarlar (en az): `title`, `teamSize`, `synergy`, `synergyHint`, `difficulty`, `diffChill`, `diffSpicy`, `diffCursed`, `roll`, `reroll`, `copyLink`, `copied`, `copyFallback`, `player` (`"Oyuncu {n}"` / `"Player {n}"`), `role`, `class`, `challenges`, `seasonMismatch` (`{link}`, `{current}`), `noGames`.

- [ ] **Step 1: Testler:**
  - `t replaces vars`: `t("en","player",{n:2})` → `"Player 2"`.
  - `detectLang`: kayıtlı `"en"` → en; kayıt yok + `"tr-TR"` → tr; kayıt yok + `"de"` → en; kayıtlı geçersiz değer → tarayıcıya düşer.
  - `detectLang survives throwing storage` (Review Focus 5): `getItem` throw eden storage → navigator dili, exception yok. `saveLang` throw eden storage → exception yok.
  - `en has every tr key with non-empty string`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Uygula. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: add tr/en i18n`.

---

### Task 8: THE FINALS verisi (kullanıcıyla birlikte)

**Files:**
- Create: `data/games/the-finals.json`

Bu görev kod değil veri görevidir. **Kullanıcı onayı olmadan dosya tamamlanmış sayılmaz.**

- [ ] **Step 1:** Web araştırması: güncel sezon (2026-11 itibarıyla) ve o sezonun class başına silah / specialization / gadget listeleri. Kaynak önceliği: resmi patch notları ve resmi site > THE FINALS wiki > diğerleri. Her liste için kaynak linkini not al.
- [ ] **Step 2:** Listeleri ve önerilen rol etiketlerini kullanıcıya tablo halinde göster (class × slot × öğe × önerilen roller). Belirsiz öğeleri ayrıca işaretle. Kullanıcı düzeltir/onaylar.
- [ ] **Step 3:** En az 8 `spicy`, 6 `cursed` meydan okuma taslağı (TR+EN) öner; kullanıcı düzenler. `compositions` için 2–5 kişilik şablon önerileri sun; kullanıcı onaylar.
- [ ] **Step 4:** Onaylanan veriyi JSON'a yaz (`modes: []`). `npm run validate` → hata yok.
- [ ] **Step 5:** Hızlı duman testi: `tests/data.test.ts` — `data/games/*.json` her biri `parseGame` ile geçer ve `rollTeam` size 5 + cursed + synergy ile 20 seed'de throw etmez.
- [ ] **Step 6:** Commit: `feat: add the finals season data`.

---

### Task 9: Arayüz

**Files:**
- Create: `src/ui/render.ts`, `src/ui/app.ts`, `src/style.css`, `tests/ui.test.ts`
- Modify: `src/main.ts`, `index.html`

**Interfaces:**
- Consumes: core public API (`src/core/index.ts`), i18n.
- Produces:
  ```ts
  // render.ts — saf: state → HTML string (textContent'e güvenli kaçış ile; innerHTML'e ham veri yok)
  export interface ViewState { game: Game; settings: RollSettings; team: PlayerLoadout[]; lang: Lang; seasonWarning: string | null }
  export function renderApp(v: ViewState): string;
  // app.ts
  export function startApp(root: HTMLElement, games: Game[], win: Window): void;
  ```

Davranış:
- `main.ts`: `import.meta.glob("../data/games/*.json", { eager: true })` → `parseGame` → `startApp`. Oyun yoksa `t("noGames")`.
- Açılış: `parseSettings(location.search)`; `hadSeed=false` ise yeni seed'le `history.replaceState`. Takım hemen hesaplanıp gösterilir (link açan herkes sonucu direkt görür).
- Kontroller: takım boyutu (1–5), "Uyumlu takım" kutusu (size 1'de disabled), zorluk (3 buton), Roll butonu, TR/EN düğmesi; oyun seçici yalnız `games.length > 1` ise.
- Ayar değişince: aynı seed, `rerolls` yeni boyuta normalize; URL `replaceState` ile güncellenir.
- Roll: `newSeed()`, rerolls sıfır, `pushState`.
- Kart reroll: `rerolls[i] += 1`, `replaceState`.
- Kartta: "Oyuncu N", rol adı (varsa), class adı, her slot adı + öğe adları, meydan okumalar.
- Sezon uyarısı: `linkSeason !== null && linkSeason !== game.season` → `t("seasonMismatch")` banner'ı.
- Linki kopyala: `navigator.clipboard.writeText(location.href)`; yoksa ya da reddedilirse, link salt-okunur bir input'ta seçili gösterilir + `copyFallback` mesajı.
- Görsel stil: sade, okunaklı, mobilde tek sütun kartlar. Detaylı görsel tasarım ayrı iş (spec 8.7).

- [ ] **Step 1: Testler** (`// @vitest-environment jsdom`, fixture oyunla):
  - `renders one card per player`: size 3 → 3 kart.
  - `escapes data`: öğe adı `<img src=x onerror=alert(1)>` olan fixture kopyası → DOM'da `img` elementi yok.
  - `reroll button updates only that card and url r param`.
  - `season mismatch shows banner` (Review Focus 3): `?s=OLD` → banner var; doğru sezonda yok.
  - `copy falls back when clipboard missing` (Review Focus 4): `navigator.clipboard` undefined → fallback input görünür, exception yok.
  - `language toggle switches text without changing result`: TR→EN sonrası kartlardaki öğe id'leri aynı, "Oyuncu 1" → "Player 1".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Uygula. **Step 4:** Run → PASS.
- [ ] **Step 5:** `npm run build` → başarılı (prebuild validate dahil). `npm run dev` ile tarayıcıda: roll, reroll, link kopyala, linki yeni sekmede aç → aynı takım; dil değiştir.
- [ ] **Step 6:** Commit: `feat: add web ui`.

---

## Kapsam dışı (bu planda yok)

Discord botu, mod/harita filtreleri, mod araştırması, ikinci oyun, deploy workflow'u (repo uzak sunucuya alındığında ayrı iş).
