# loadout-roulette — Tasarım Dokümanı

**Tarih:** 2026-11-26
**Durum:** Onay bekliyor
**İlk oyun:** THE FINALS

## 1. Amaç ve neden

Arkadaş grubuyla oynarken eğlence için rastgele loadout ve meydan okuma üreten bir web sayfası. "Roll"a basınca her oyuncu için class, silah, specialization, 3 gadget ve (zorluğa göre) meydan okuma çıkar. Sonuç bir seed'e bağlıdır; link Discord'a atıldığında takımdaki herkes birebir aynı sonucu görür.

Proje adı bilinçli olarak oyundan bağımsız: ileride başka oyunlar eklenecek. Bu yüzden kod oyun-bağımsız, oyun bilgisi tamamen veri dosyasında.

## 2. Hedefler

- Tek tıkla roll; sonuç URL'de (seed + ayarlar) taşınır, aynı link = aynı sonuç.
- Takım boyutu 1–5 seçilebilir (lobi boyutları).
- **Uyumlu takım** onay kutusu (opsiyonel): işaretliyse oyunculara birbirini tamamlayan roller dağıtılır ve loadout'lar o role göre çekilir; işaretsizse herkes bağımsız, tamamen rastgele.
- Zorluk seviyeleri:
  - **Chill** — sadece loadout
  - **Spicy** — + 1 meydan okuma
  - **Cursed** — + 2 meydan okuma, absürt kurallar dahil
- Oyun verisi tek bir JSON dosyasında; sezon değişince sadece o dosya güncellenir.
- Tek oyuncu yeniden roll edilebilir; diğerlerinin sonucu değişmez ve yeni durum da linkte taşınır.
- Çift dil: Türkçe ve İngilizce arayüz + meydan okuma metinleri.
- Veri dosyası şemayla doğrulanır; hatalı veri build/test aşamasında yakalanır.
- Roll mantığı arayüzden ayrı, saf bir modül — ileride Discord botu aynı modülü Node'da kullanabilsin.

## 3. Kapsam dışı (şimdilik)

Sonraya bırakılanlar — tasarım bunlara yer açar ama uygulamaz:

- Discord botu ve `/roulette` komutu (kesin değil, belki).
- **Canlı oda** (sabit oda linki; roll/reroll herkesin sayfasında anında güncellenir). Öneri: Firebase Realtime Database, odada sadece `RollSettings` tutulur, loadout yine istemcide hesaplanır. İlk sürümden sonraki ilk geliştirme adayı. İlk sürümde her roll yeni link üretir; ekip ekran paylaşımıyla idare eder.
- Oyun modu seçimi ve moda göre havuz filtreleme (veride `modes` alanı için yer ayrılır, kod okumaz).
- Harita bazlı roll (ileride işaretlenebilir seçenek olarak).
- Reddit/blog gibi kaynaklardan "hangi modda ne gerekli" araştırması.
- İkinci bir oyun (şema destekler, ama şimdi sadece THE FINALS).
- Kullanıcı hesabı, backend, veritabanı.

## 4. Anti-hedefler (çalışsa bile başarısızlık sayılır)

- **Uydurma veya yanlış oyun verisi.** Silah/gadget/specialization listeleri ezberden yazılmaz; güncel sezona göre kullanıcıyla birlikte doldurulur ve doğrulanır.
- **Aynı linkin farklı kişilerde farklı sonuç vermesi.** Determinizm pazarlık konusu değil.
- **Oyun-özel mantığın koda gömülmesi** (ör. `if (class === "Heavy")`). Yeni oyun eklemek kod değil veri işi olmalı.

## 5. Kısıtlar

- Statik site; sunucu yok. GitHub Pages / Netlify gibi ücretsiz statik hosting.
- Node kurulu geliştirme ortamı (Windows).
- Veri sezonluk değişir; eski linkler yeni veriyle farklı sonuç verebilir (bkz. 8.4).

## 6. Yaklaşımlar

| Yaklaşım | Artı | Eksi |
|---|---|---|
| A) Saf HTML/CSS/JS + JSON | Build yok, en basit | Bot ile mantık paylaşımı zor; veri doğrulaması yok |
| **B) Vite + TypeScript, statik çıktı** ✅ | Roll mantığı ayrı modül (bot yeniden kullanır), şema doğrulama, testler | Node + build adımı |
| C) React/Next | Bileşen ekosistemi | Bu boyut için gereksiz ağırlık |

**Seçilen: B** (kullanıcı kararı). Gerekçe: bot ve çoklu oyun planı zaten var; mantığı şimdiden UI'dan ayırmak en çok orada işe yarar.

## 7. Kullanıcının verdiği kararlar

- Discord botu şimdi yok.
- Mod seçimi şimdi yok; roll her zaman tüm havuzdan çeker. Mod filtreleme sonra, havuz filtreleme yöntemiyle (ağırlıklandırma değil).
- Takım boyutu 1–5.
- Uyumlu takım opsiyonel bir onay kutusu.
- Roller: support/heal, frontline (heavy/tank), flanker (light assassin), sniper/uzun menzil vb. — rol listesi onaylandı.
- Harita bazlı roll sonra.
- Teknoloji: Vite + TypeScript.
- Çift dil (TR/EN).
- Tek oyuncu reroll var.

## 8. Tasarım

### 8.1 Proje yapısı

```
loadout-roulette/
  data/
    games/
      the-finals.json        # oyun verisi (sezonluk güncellenen tek dosya)
  src/
    core/                    # saf mantık — DOM yok, bot da kullanır
      rng.ts                 # seed → deterministik PRNG
      schema.ts              # zod şeması + tipler
      roll.ts                # oyuncu/takım roll mantığı
      roles.ts               # uyumlu takım rol dağıtımı
      url.ts                 # ayarlar <-> URL parametreleri
    ui/                      # DOM/arayüz
    main.ts
  tests/                     # vitest
  index.html
```

### 8.2 Veri şeması (oyun-bağımsız)

Her oyun kendi class'larını, slotlarını, rollerini ve meydan okumalarını tanımlar. Kod "silah" veya "gadget" kavramını bilmez; sadece slotları bilir.

```jsonc
{
  "id": "the-finals",
  "name": "THE FINALS",
  "season": "S?",                 // veri sürümü; URL'ye yazılır
  "roles": [
    { "id": "support",  "name": "Support / Heal" },
    { "id": "frontline","name": "Frontline" },
    { "id": "flanker",  "name": "Flanker / Assassin" },
    { "id": "sniper",   "name": "Uzun menzil" }
  ],
  "slots": [
    { "id": "weapon",         "name": "Silah",          "count": 1 },
    { "id": "specialization", "name": "Specialization", "count": 1 },
    { "id": "gadget",         "name": "Gadget",         "count": 3 }
  ],
  "classes": [
    {
      "id": "heavy", "name": "Heavy",
      "items": {
        "weapon":         [ { "id": "ks-23", "name": "KS-23", "roles": ["frontline"], "modes": [] } ],
        "specialization": [ { "id": "mesh-shield", "name": "Mesh Shield", "roles": ["frontline","support"] } ],
        "gadget":         [ /* ... */ ]
      }
    }
  ],
  "challenges": [
    { "id": "jump-only", "text": { "tr": "Sadece zıplayarak ilerle", "en": "Move only by jumping" }, "tier": "spicy" },
    { "id": "...",       "text": { "tr": "...", "en": "..." },                                     "tier": "cursed" }
  ],
  "compositions": {               // uyumlu modda takım boyutuna göre rol şablonları
    "2": [["support","frontline"], ["flanker","frontline"]],
    "3": [["support","frontline","flanker"], ["support","frontline","sniper"]]
  }
}
```

Kurallar:
- `roles` ve `modes` öğe başına opsiyonel dizilerdir. `modes` şimdi okunmaz; boş bırakılabilir.
- Her öğenin `roles` değerleri `roles` listesinde tanımlı olmalı; `compositions` içindeki roller de öyle. Şema doğrulaması bunu kontrol eder.
- Bir class'ın bir slotunda `count`'tan az öğe varsa doğrulama hatası.
- Meydan okuma `tier`: `spicy` (normal) veya `cursed` (absürt).
- Çevrilmesi gereken metinler (`challenges[].text`, rol adları, slot adları) `{ "tr": ..., "en": ... }` nesnesidir; iki dil de zorunlu. Oyun içi özel adlar (silah, gadget, class) tek dizedir, oyundaki İngilizce haliyle kalır.

### 8.3 Deterministik roll

- **Seed:** 6 karakterlik base36 dizesi (ör. `8f3a2k`); "Roll" yeni seed üretir. URL'de verilmişse o kullanılır.
- **PRNG:** seed dizesi bir string hash'iyle (cyrb128/xmur3) 32-bit duruma çevrilir, `sfc32` veya `mulberry32` ile sayı üretilir. `Math.random` hiçbir yerde kullanılmaz.
- **Seçim:** Fisher–Yates karıştırma / indeksle seçim; tekrarsız seçimler (3 gadget, 2 meydan okuma) karıştırılmış listeden ilk N.
- Aynı `(seed, season, ayarlar, reroll sayaçları)` → aynı takım; hem tarayıcıda hem Node'da.
- **Takım seviyesi** (uyumlu moddaki rol dağıtımı) ana seed'den çekilir: `rng(seed + ":team")`.
- **Oyuncu seviyesi** her oyuncu için ayrı akıştan çekilir: `rng(seed + ":p" + i + ":" + rerollCount[i])`. Böylece bir oyuncuyu reroll etmek sadece onun sayacını artırır; diğer oyuncular ve rol dağıtımı değişmez.
- Oyuncu içinde roll sırası sabittir: class → slotlar (tanım sırasıyla) → meydan okumalar.

### 8.3.1 Tek oyuncu reroll

- Her oyuncu kartında "Yeniden roll" butonu. Basınca o oyuncunun sayacı +1, sonuç ve URL güncellenir.
- Uyumlu modda reroll oyuncunun **rolünü korur**; sadece o role uygun yeni bir loadout gelir (takım uyumu bozulmaz).
- Ana "Roll" butonu yeni seed üretir ve tüm sayaçları sıfırlar.
- Takımdaki herkes reroll'lu linki açınca aynı sonucu görür.

### 8.4 URL

`?seed=8f3a2k&size=3&synergy=1&diff=spicy&game=the-finals&s=S9&r=0.2.0`

- `r`: oyuncu başına reroll sayaçları, noktayla ayrılmış. Hepsi 0 ise yazılmaz (link kısa kalır). Eksik değerler 0 kabul edilir.
- Dil URL'ye **yazılmaz**: herkes linki kendi dilinde görür (bkz. 8.10).
- Eksik/geçersiz parametreler varsayılana düşer (size=1, synergy=0, diff=chill, game=ilk oyun, r=hepsi 0); hata göstermez.
- `s` (sezon) mevcut veriyle uyuşmazsa sonuç yine gösterilir, ama "Bu link eski sezona ait, sonuç farklı olabilir" uyarısı çıkar.

### 8.5 Takım ve uyumlu mod

- **Uyumlu kapalı:** her oyuncu bağımsız: rastgele class, sonra o class'ın her slotundan rastgele öğe(ler).
- **Uyumlu açık:**
  1. Takım boyutuna uygun `compositions` şablonlarından biri seçilir, roller oyunculara karıştırılarak dağıtılır. Şablon yoksa roller listesinden tekrarsız (5 kişide gerekirse tekrarlı ve dengeli) dağıtılır.
  2. Oyuncunun rolü R ise: R etiketli en az bir öğesi olan class'lar arasından class seçilir.
  3. Her slot için R etiketli öğeler varsa havuz onlarla sınırlanır; yoksa class'ın tüm havuzu kullanılır. Çok adetli slotlarda (gadget ×3) en az biri R etiketli, kalanı tüm havuzdan.
  4. Arayüzde oyuncunun rolü gösterilir.
- Size=1'de uyumlu kutusu devre dışıdır.
- **Rol uyumu** (uyumlu modda ayar; URL `fit=strict|loose`, varsayılan `balanced` yazılmaz): her slotun ilk öğesinin rol havuzundan gelme ihtimali Sıkı %100, Dengeli %70, Gevşek %40; kalan durumda tüm havuzdan. "En az bir role uygun öğe" garantisi, rol havuzu olan slotlardan rastgele seçilen bir "çapa" slotla sağlanır. (Kullanıcı kararı, 2026-11-26.)

### 8.6 Meydan okumalar

- Chill: 0. Spicy: 1 (`spicy` tier'dan). Cursed: 2 (en az biri `cursed` tier, diğeri herhangi).
- Oyuncu başına ayrı çekilir; zorluk takım için ortaktır. Bir oyuncu aynı meydan okumayı iki kez almaz.

### 8.7 Arayüz

- Ayarlar: takım boyutu (1–5), "Uyumlu takım" kutusu, zorluk (Chill/Spicy/Cursed), büyük "Roll" butonu.
- Sonuç: her oyuncu için bir kart (Oyuncu N, rol, class, silah, specialization, 3 gadget, meydan okumalar, "Yeniden roll" butonu).
- Köşede TR/EN dil düğmesi.
- "Linki kopyala" butonu; panoya tam URL'yi kopyalar.
- Oyun seçici yalnız birden fazla oyun olunca görünür.
- Görsel stil ve tasarım ayrıca kullanıcıyla netleştirilecek (mockup ile); bu doküman sadece içerik ve davranışı tanımlar.

### 8.8 Veri doldurma süreci

- Güncel sezon listeleri ezberden yazılmaz. Güncel sezon tespit edilir, resmi kaynaklardan (patch notları, wiki) liste çıkarılır, kullanıcıya gösterilir ve onayıyla JSON'a yazılır.
- Rol etiketleri kullanıcıyla birlikte atanır.
- Meydan okuma listesi (spicy/cursed) taslak olarak önerilir, kullanıcı düzenler.

### 8.10 Çift dil

- Arayüz metinleri `src/ui/i18n/tr.ts` ve `en.ts` içinde, aynı anahtar setiyle (TypeScript eksik anahtarı derleme hatası yapar). Kütüphane yok; basit bir `t(key)` yeterli.
- Oyun verisindeki çevrilebilir metinler 8.2'deki `{tr, en}` biçiminde.
- Dil seçimi: önce `localStorage`, yoksa tarayıcı dili (`tr*` → TR, değilse EN). Düğmeyle değiştirilir ve kaydedilir.
- Dil roll sonucunu etkilemez; core modülü dil bilmez, sadece id döndürür. Metin seçimi UI katmanında.

### 8.9 Doğrulama ve test

- `zod` şeması; `npm run validate` veri dosyasını doğrular, `build` öncesi otomatik çalışır.
- vitest testleri:
  - aynı seed+ayar → aynı sonuç; farklı seed → (pratikte) farklı sonuç
  - gadget'lar tekrarsız, hepsi seçilen class'a ait
  - uyumlu modda rol dağılımı şablona uyar; öğeler role uyar (varsa)
  - zorluk → doğru sayıda ve tier'da meydan okuma
  - URL parse/serialize gidiş-dönüş; geçersiz değerler varsayılana düşer
  - tek oyuncu reroll: sadece o oyuncu değişir; uyumlu modda rolü korunur
  - şema: geçersiz rol referansı / eksik öğe / eksik çeviri (tr veya en) reddedilir
- Hedef: core modülünde %80+ kapsam.

## 9. Builder'a bırakılanlar

- Hash/PRNG algoritmasının tam seçimi (cyrb128+sfc32 veya xmur3+mulberry32).
- Dosya içi organizasyon, yardımcı fonksiyonlar.
- Deploy yapılandırması (GitHub Pages workflow) — repo git'e alındığında.

## 10. Builder'ın verdiği kararlar (kullanıcı kontrol etsin)

- Seed 6 karakter base36 (fikirdeki `8f3a` örneğinden biraz uzun; çakışma riskini azaltır).
- Sezon değişince eski linkler uyarıyla birlikte yeni veriyle çalışır (eski sezon verisi saklanmaz).
- Uyumlu modda gadget'ların en az biri role uygun, kalanı serbest.
- Cursed'de en az bir absürt meydan okuma garantili.
- Uyumlu modda takım boyutu rol sayısını aşarsa roller dengeli tekrar eder.
- Dil URL'de taşınmaz; herkes kendi dilinde görür.
- Reroll uyumlu modda oyuncunun rolünü korur.
- i18n için kütüphane yok, basit anahtar sözlüğü.
