# Republic Rumble — Character Sheet

Generated from `packages/content/src/fighters.ts` by `pnpm docs:characters`. Do not edit by hand.

Every fighter owns exactly one attack. Identity comes from the `shape` + `behavior` pair and the fixed cadence, never from a skill list. All portraits and effects below are placeholders; the listed art slots are optional and can be dropped in without touching engine mechanics.

## Roster at a glance

| Fighter | Role | Attack | Pattern | Count | Interval | Telegraph | Damage | HP |
|---|---|---|---|---:|---:|---:|---:|---:|
| PRABOWO | Heavy Provisioner | Supply Volley | `spread` + `straight` | 3× | 2.5s | 0.50s | 70 | 1240 |
| LUHUT | Ring Coordinator | Coordination Ring | `ring` + `straight` | 8× | 3.3s | 0.60s | 98 | 1120 |
| JOKOWI | Tracking Striker | Blusukan Strike | `lance` + `homing` | 1× | 2.3s | 0.42s | 96 | 955 |
| FEBRIE | Dossier Tracker | Case File Barrage | `stream` + `homing` | 4× | 3.1s | 0.50s | 31 | 1020 |
| HAJI ISAM | Conveyor Zoner | Coal Conveyor | `stream` + `straight` | 6× | 3.4s | 0.66s | 43 | 1180 |
| BAHLIL | Spill Denier | Fuel Spill | `ring` + `mine` | 6× | 3.6s | 0.55s | 110 | 950 |
| HASAN NASBI | Rapid Briefer | Soundbite Fan | `spread` + `straight` | 5× | 2.1s | 0.28s | 30 | 880 |
| RUDY MAS'UD | Lane Wrecker | Returned Convoy | `lance` + `straight` | 1× | 3.9s | 0.85s | 186 | 1060 |
| SUDEWO | Return Assessor | Assessment Boomerang | `spread` + `boomerang` | 2× | 2.9s | 0.45s | 58 | 1140 |
| HOTMAN PARIS | Recall Counter | Objection Rings | `ring` + `boomerang` | 4× | 2.5s | 0.48s | 84 | 1000 |
| SUFMI DASCO | Triple Gaveller | Gavel Shockwave | `shockwave` + `straight` | 3× | 2.8s | 0.60s | 93 | 1090 |
| PUAN | Plenary Pulse | Plenary Pulse | `shockwave` + `straight` | 1× | 2.8s | 0.90s | 202 | 1120 |
| MEGAWATI | Charging Commander | Banteng Charge | `charge` + `straight` | 1× | 4.5s | 0.80s | 177 | 1360 |
| LISTYO SIGIT | Lane Closer | Cone Minefield | `mine-line` + `mine` | 5× | 3.5s | 0.50s | 66 | 1130 |
| SJAFRIE | Orbit Guard | Shield Orbit | `orbit` + `orbit` | 3× | 4.8s | 0.40s | 51 | 1360 |

## Sheets

### PRABOWO — Prabowo (Parody)

*Logistik berat, dikirim tiga peti sekaligus.*

- **Role**: Heavy Provisioner (`tank`)
- **Stats**: 1240 HP · 430 px/s cruise · 2.6 rad/s turn · radius 76 px · preferred range 300 px
- **Attack**: Supply Volley — `spread` shape with `straight` behavior, 3× per cycle
- **Cadence**: 0.50s telegraph, then release, every 2.5s
- **Damage**: 70 per hit · knockback 300
- **Parameters**: spread 0.50 rad · speed 640 px/s · 1 wall bounce
- **Renderer**: `crate` · sound family `heavy-projectile-launch` · signature `supply-volley-signature`
- **Art slots**: `assets/fighters/prabowo/idle.png` · `assets/fighters/prabowo/moving.png` · `assets/fighters/prabowo/windup.png` · `assets/fighters/prabowo/attacking.png` · `assets/fighters/prabowo/hurt.png`

### LUHUT — Luhut (Parody)

*Semua arah dikoordinasikan sekaligus.*

- **Role**: Ring Coordinator (`controller`)
- **Stats**: 1120 HP · 470 px/s cruise · 3.1 rad/s turn · radius 72 px · preferred range 340 px
- **Attack**: Coordination Ring — `ring` shape with `straight` behavior, 8× per cycle
- **Cadence**: 0.60s telegraph, then release, every 3.3s
- **Damage**: 98 per hit · knockback 240
- **Parameters**: speed 500 px/s · 1 wall bounce
- **Renderer**: `orb` · sound family `light-projectile-launch` · signature `coordination-ring-signature`
- **Art slots**: `assets/fighters/luhut/idle.png` · `assets/fighters/luhut/moving.png` · `assets/fighters/luhut/windup.png` · `assets/fighters/luhut/attacking.png` · `assets/fighters/luhut/hurt.png`

### JOKOWI — Jokowi (Parody)

*Pilarnya nyari sendiri ke mana kamu lari.*

- **Role**: Tracking Striker (`hybrid`)
- **Stats**: 955 HP · 560 px/s cruise · 4.4 rad/s turn · radius 68 px · preferred range 380 px
- **Attack**: Blusukan Strike — `lance` shape with `homing` behavior, 1× per cycle
- **Cadence**: 0.42s telegraph, then release, every 2.3s
- **Damage**: 96 per hit · knockback 420
- **Parameters**: speed 620 px/s · homing 2.7 rad/s
- **Renderer**: `pillar` · sound family `light-projectile-launch` · signature `blusukan-strike-signature`
- **Art slots**: `assets/fighters/jokowi/idle.png` · `assets/fighters/jokowi/moving.png` · `assets/fighters/jokowi/windup.png` · `assets/fighters/jokowi/attacking.png` · `assets/fighters/jokowi/hurt.png`
- **Note**: Kemampuan adalah mekanik game fiksi.

### FEBRIE — Febrie Adriansyah (Parody)

*Berkasnya nempel, satu per satu.*

- **Role**: Dossier Tracker (`controller`)
- **Stats**: 1020 HP · 495 px/s cruise · 3.6 rad/s turn · radius 70 px · preferred range 420 px
- **Attack**: Case File Barrage — `stream` shape with `homing` behavior, 4× per cycle
- **Cadence**: 0.50s telegraph, then release, every 3.1s
- **Damage**: 31 per hit · knockback 190
- **Parameters**: burst interval 0.17s · speed 660 px/s · homing 1.9 rad/s
- **Renderer**: `file` · sound family `paper-flutter` · signature `case-file-barrage-signature`
- **Art slots**: `assets/fighters/febrie/idle.png` · `assets/fighters/febrie/moving.png` · `assets/fighters/febrie/windup.png` · `assets/fighters/febrie/attacking.png` · `assets/fighters/febrie/hurt.png`
- **Note**: Objek bukti bersifat generik dan tidak menyiratkan kepemilikan pribadi.

### HAJI ISAM — Haji Isam (Parody)

*Sabuk berjalan tidak pernah berhenti.*

- **Role**: Conveyor Zoner (`ranged`)
- **Stats**: 1180 HP · 445 px/s cruise · 2.7 rad/s turn · radius 75 px · preferred range 460 px
- **Attack**: Coal Conveyor — `stream` shape with `straight` behavior, 6× per cycle
- **Cadence**: 0.66s telegraph, then release, every 3.4s
- **Damage**: 43 per hit · knockback 210
- **Parameters**: burst interval 0.11s · speed 560 px/s · 2 wall bouncees
- **Renderer**: `coal` · sound family `coal-impact` · signature `coal-conveyor-signature`
- **Art slots**: `assets/fighters/haji-isam/idle.png` · `assets/fighters/haji-isam/moving.png` · `assets/fighters/haji-isam/windup.png` · `assets/fighters/haji-isam/attacking.png` · `assets/fighters/haji-isam/hurt.png`

### BAHLIL — Bahlil (Parody)

*Tumpahannya melingkar, jangan mepet.*

- **Role**: Spill Denier (`controller`)
- **Stats**: 950 HP · 520 px/s cruise · 3.8 rad/s turn · radius 67 px · preferred range 300 px
- **Attack**: Fuel Spill — `ring` shape with `mine` behavior, 6× per cycle
- **Cadence**: 0.55s telegraph, then release, every 3.6s
- **Damage**: 110 per hit · knockback 260
- **Parameters**: speed 240 px/s · arms after 0.35s
- **Renderer**: `fuel` · sound family `fuel-splash` · signature `fuel-spill-signature`
- **Art slots**: `assets/fighters/bahlil/idle.png` · `assets/fighters/bahlil/moving.png` · `assets/fighters/bahlil/windup.png` · `assets/fighters/bahlil/attacking.png` · `assets/fighters/bahlil/hurt.png`

### HASAN NASBI — Hasan Nasbi (Parody)

*Lima kutipan per tarikan napas.*

- **Role**: Rapid Briefer (`ranged`)
- **Stats**: 880 HP · 590 px/s cruise · 4.8 rad/s turn · radius 65 px · preferred range 480 px
- **Attack**: Soundbite Fan — `spread` shape with `straight` behavior, 5× per cycle
- **Cadence**: 0.28s telegraph, then release, every 2.1s
- **Damage**: 30 per hit · knockback 150
- **Parameters**: spread 0.95 rad · speed 800 px/s · 2 wall bouncees
- **Renderer**: `quote` · sound family `speech-bubble-pop` · signature `soundbite-fan-signature`
- **Art slots**: `assets/fighters/hasan-nasbi/idle.png` · `assets/fighters/hasan-nasbi/moving.png` · `assets/fighters/hasan-nasbi/windup.png` · `assets/fighters/hasan-nasbi/attacking.png` · `assets/fighters/hasan-nasbi/hurt.png`

### RUDY MAS'UD — Rudy Mas'ud (Parody)

*Satu kendaraan, satu garis lurus, telat sedikit habis.*

- **Role**: Lane Wrecker (`ranged`)
- **Stats**: 1060 HP · 460 px/s cruise · 2.9 rad/s turn · radius 72 px · preferred range 440 px
- **Attack**: Returned Convoy — `lance` shape with `straight` behavior, 1× per cycle
- **Cadence**: 0.85s telegraph, then release, every 3.9s
- **Damage**: 186 per hit · knockback 640
- **Parameters**: speed 1120 px/s
- **Renderer**: `car` · sound family `vehicle-approach` · signature `returned-convoy-signature`
- **Art slots**: `assets/fighters/rudy-masud/idle.png` · `assets/fighters/rudy-masud/moving.png` · `assets/fighters/rudy-masud/windup.png` · `assets/fighters/rudy-masud/attacking.png` · `assets/fighters/rudy-masud/hurt.png`

### SUDEWO — Sudewo (Parody)

*Surat yang dilempar selalu balik lagi.*

- **Role**: Return Assessor (`controller`)
- **Stats**: 1140 HP · 440 px/s cruise · 2.8 rad/s turn · radius 74 px · preferred range 360 px
- **Attack**: Assessment Boomerang — `spread` shape with `boomerang` behavior, 2× per cycle
- **Cadence**: 0.45s telegraph, then release, every 2.9s
- **Damage**: 58 per hit · knockback 250
- **Parameters**: spread 0.38 rad · speed 620 px/s · hits target up to 2× · returns after 0.70s
- **Renderer**: `tax-paper` · sound family `paper-flutter` · signature `assessment-boomerang-signature`
- **Art slots**: `assets/fighters/sudewo/idle.png` · `assets/fighters/sudewo/moving.png` · `assets/fighters/sudewo/windup.png` · `assets/fighters/sudewo/attacking.png` · `assets/fighters/sudewo/hurt.png`

### HOTMAN PARIS — Hotman Paris (Parody)

*Cincinnya keluar, lalu menagih balik.*

- **Role**: Recall Counter (`hybrid`)
- **Stats**: 1000 HP · 540 px/s cruise · 4.1 rad/s turn · radius 70 px · preferred range 330 px
- **Attack**: Objection Rings — `ring` shape with `boomerang` behavior, 4× per cycle
- **Cadence**: 0.48s telegraph, then release, every 2.5s
- **Damage**: 84 per hit · knockback 260
- **Parameters**: speed 580 px/s · hits target up to 2× · returns after 0.62s
- **Renderer**: `ring` · sound family `boomerang-return` · signature `objection-rings-signature`
- **Art slots**: `assets/fighters/hotman-paris/idle.png` · `assets/fighters/hotman-paris/moving.png` · `assets/fighters/hotman-paris/windup.png` · `assets/fighters/hotman-paris/attacking.png` · `assets/fighters/hotman-paris/hurt.png`

### SUFMI DASCO — Sufmi Dasco (Parody)

*Ketuk palu tiga kali, ruangan langsung kosong.*

- **Role**: Triple Gaveller (`hybrid`)
- **Stats**: 1090 HP · 505 px/s cruise · 3.5 rad/s turn · radius 72 px · preferred range 250 px
- **Attack**: Gavel Shockwave — `shockwave` shape with `straight` behavior, 3× per cycle
- **Cadence**: 0.60s telegraph, then release, every 2.8s
- **Damage**: 93 per hit · knockback 460
- **Parameters**: burst interval 0.30s · blast 370 px
- **Renderer**: `gavel` · sound family `gavel-slam` · signature `gavel-shockwave-signature`
- **Art slots**: `assets/fighters/sufmi-dasco/idle.png` · `assets/fighters/sufmi-dasco/moving.png` · `assets/fighters/sufmi-dasco/windup.png` · `assets/fighters/sufmi-dasco/attacking.png` · `assets/fighters/sufmi-dasco/hurt.png`

### PUAN — Puan Maharani (Parody)

*Sekali sidang dibuka, seluruh ruangan terdorong.*

- **Role**: Plenary Pulse (`controller`)
- **Stats**: 1120 HP · 480 px/s cruise · 3.2 rad/s turn · radius 70 px · preferred range 270 px
- **Attack**: Plenary Pulse — `shockwave` shape with `straight` behavior, 1× per cycle
- **Cadence**: 0.90s telegraph, then release, every 2.8s
- **Damage**: 202 per hit · knockback 700
- **Parameters**: blast 500 px
- **Renderer**: `wave` · sound family `shockwave-burst` · signature `plenary-pulse-signature`
- **Art slots**: `assets/fighters/puan/idle.png` · `assets/fighters/puan/moving.png` · `assets/fighters/puan/windup.png` · `assets/fighters/puan/attacking.png` · `assets/fighters/puan/hurt.png`

### MEGAWATI — Megawati (Parody)

*Kalau sudah ancang-ancang, minggir.*

- **Role**: Charging Commander (`tank`)
- **Stats**: 1360 HP · 425 px/s cruise · 2.4 rad/s turn · radius 78 px · preferred range 280 px
- **Attack**: Banteng Charge — `charge` shape with `straight` behavior, 1× per cycle
- **Cadence**: 0.80s telegraph, then release, every 4.5s
- **Damage**: 177 per hit · knockback 760
- **Parameters**: blast 195 px · charge 1240 px/s for 0.55s
- **Renderer**: `bull` · sound family `charge-impact` · signature `banteng-charge-signature`
- **Art slots**: `assets/fighters/megawati/idle.png` · `assets/fighters/megawati/moving.png` · `assets/fighters/megawati/windup.png` · `assets/fighters/megawati/attacking.png` · `assets/fighters/megawati/hurt.png`

### LISTYO SIGIT — Listyo Sigit (Parody)

*Kerucutnya dipasang lurus ke arah kamu.*

- **Role**: Lane Closer (`controller`)
- **Stats**: 1130 HP · 500 px/s cruise · 3.4 rad/s turn · radius 72 px · preferred range 390 px
- **Attack**: Cone Minefield — `mine-line` shape with `mine` behavior, 5× per cycle
- **Cadence**: 0.50s telegraph, then release, every 3.5s
- **Damage**: 66 per hit · knockback 300
- **Parameters**: burst interval 0.09s · speed 300 px/s · arms after 0.30s
- **Renderer**: `cone` · sound family `mine-arm` · signature `cone-minefield-signature`
- **Art slots**: `assets/fighters/listyo-sigit/idle.png` · `assets/fighters/listyo-sigit/moving.png` · `assets/fighters/listyo-sigit/windup.png` · `assets/fighters/listyo-sigit/attacking.png` · `assets/fighters/listyo-sigit/hurt.png`

### SJAFRIE — Sjafrie Sjamsoeddin (Parody)

*Perisainya berputar, tidak perlu dilempar.*

- **Role**: Orbit Guard (`tank`)
- **Stats**: 1360 HP · 435 px/s cruise · 2.5 rad/s turn · radius 79 px · preferred range 230 px
- **Attack**: Shield Orbit — `orbit` shape with `orbit` behavior, 3× per cycle
- **Cadence**: 0.40s telegraph, then release, every 4.8s
- **Damage**: 51 per hit · knockback 320
- **Parameters**: hits target up to 3× · orbit 155 px @ 3.1 rad/s
- **Renderer**: `disc` · sound family `orbit-hum` · signature `shield-orbit-signature`
- **Art slots**: `assets/fighters/sjafrie/idle.png` · `assets/fighters/sjafrie/moving.png` · `assets/fighters/sjafrie/windup.png` · `assets/fighters/sjafrie/attacking.png` · `assets/fighters/sjafrie/hurt.png`
