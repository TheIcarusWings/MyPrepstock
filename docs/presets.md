# Country presets: sources and verification

Task T6 (architecture.md §4.15, §14.6, §19). Code: `app/src/presets/`. Texts: `app/src/i18n/locales/*/presets.json`.

Each preset value carries a provenance record in its data file (`provenance` in `pt.ts`). There are three kinds:

- `official`: quoted from the source, with the Portuguese wording and an English translation.
- `pendingVerification`: from a source that has not been read yet. A preset with any such value cannot have a `source`.
- `appDefault`: an editable MyPrepstock default.

The schema test (`src/presets/presets.test.ts`) enforces these rules.

## Portugal: verified 24 Nov 2026

### Sources

| # | Publisher | Title | URL | Date | Status |
|---|---|---|---|---|---|
| **S1** (primary) | Autoridade Nacional de Proteção Civil (ANEPC's name before 2019), with the Associação Portuguesa de Seguradores. Hosted by ANEPC. | "Sismos – Prepare-se e proteja-se" (cover: "SISMOS / PREPARE-SE e PROTEJA-SE") | https://prociv.gov.pt/media/ovjbpe1c/sismos-prepare-se-e-proteja-se.pdf | Imprint: "Novembro de 2018". The ANEPC home page and Documentação page list it as "nov. 2019". PDF created 18 Dec 2018. | **Read in full** on 24 Nov 2026 (5-page A5 PDF, 186,544 bytes, text extracted with pdftotext). |
| S2 | ANEPC | Home page (https://prociv.gov.pt/pt/home/), site map (`/pt/site-map/`), Documentação (`/pt/documentacao/`) | — | 24 Nov 2026 | Read. They link S1 as the citizen preparedness leaflet. No separate "kit de emergência" or "mochila" page or other household-reserve document exists in the site map or the documentation list. |
| S3 | ANEPC | "Depressão Charles – medidas preventivas" (`/pt/noticias/depressao-charles-medidas-preventivas/`) | — | date not recorded | Read. Storm precautions only; no kit or reserve guidance. |
| S3b | ANEPC | "Apoio às populações" (`/pt/prevencao-e-preparacao/apoio-as-populacoes/`) | — | — | Read. No kit, reserve or quantity guidance. |
| S4 (secondary, EU context) | European Commission | EU Preparedness Union Strategy (IP/25/856, March 2025); SWD(2026) 826 on self-sufficiency (30 Oct 2026) | https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_25_856/IP_25_856_EN.pdf ; https://ec.europa.eu/echo/files/policies/preparedness/guidelines_preparedness_selfsufficiency.pdf | Mar 2025; 30 Oct 2026 | **Not fetched** (host not allowed in this environment). Web-search summaries only: a minimum of 72 hours of self-sufficiency, and no litres-per-person figure. Context only; no preset value relies on it. |

`www.prociv.gov.pt` reset every connection during the session; `prociv.gov.pt` (apex) worked after retries.

### Verbatim quotes from S1

Q1, kit definition (panel "KIT DE EMERGÊNCIA"):
> "Um kit de emergência é um conjunto de equipamentos e produtos acondicionáveis numa mochila, para serem utilizados nas primeiras horas ou dias após um acidente grave ou catástrofe, caso a prestação do socorro e o fornecimento de bens e serviços essenciais estejam afetados."

*An emergency kit is a set of equipment and products that can be packed in a backpack, to be used in the first hours or days after a serious accident or disaster, if rescue services and the supply of essential goods and services are affected.*

Q2, what the kit must be:
> "Note que o kit de emergência deve: • Ser preparado atempadamente • Estar adaptado às necessidades de cada pessoa • Estar acessível em casa, na escola, no local de trabalho ou no automóvel • Ser revisto e atualizado com regularidade."

*Note that the emergency kit must: be prepared in advance; be adapted to each person's needs; be accessible at home, at school, at work or in the car; be reviewed and updated regularly.*

Q3, kit contents:
> "No seu kit de emergência, deve incluir: • Estojo de primeiros socorros • Medicação habitual • Água e comida não perecível • Produtos de higiene pessoal • Muda de roupa • Rádio, lanterna e apito • Powerbank para telemóvel • Contacto de familiares e amigos • Cópia de documentos importantes • Dinheiro"

*Your emergency kit should include: first-aid kit; usual medication; water and non-perishable food; personal hygiene products; change of clothes; radio, torch and whistle; power bank for the mobile phone; contacts of family and friends; copies of important documents; money.*

Q4, household reserve ("ANTES", before an earthquake):
> "Tenha em casa uma reserva de água e alimentos enlatados, para dois ou três dias, bem como um extintor (atenção: verifique com periodicidade os prazos de validade)."

*Keep at home a reserve of water and canned food for two or three days, as well as a fire extinguisher (note: check the expiry dates regularly).*

Q5, related advice in the same section:
> "Organize o seu kit de emergência. O kit deve ficar guardado num lugar acessível e conhecido por todos, incluindo as crianças." … "Tenha à mão, em local acessível, os números de telefone de serviços de emergência."

*Organise your emergency kit. It should be kept in an accessible place known to everyone, including the children. … Keep the phone numbers of the emergency services to hand, in an accessible place.*

S1 contains **no water quantity per person or per day**, and no quantities for any item except "um extintor" (one extinguisher).

### How each Portugal value maps to the source

| Value in `pt.ts` | Value | Provenance |
|---|---|---|
| `waterMlPerPersonPerDay` | 3000 ml | **App default.** S1 gives no per-person figure (Q4 says only "a reserve of water … for two or three days"). |
| `targetDays` | 7 | **App default (owner decision).** S1 says 2–3 days (Q4); the EU says at least 72 h (S4, secondary). See the differences below. |
| `water` (waterTarget) | — | Official, Q3 "Água e comida não perecível"; also Q4. |
| `food` (foodTarget) | — | Official, Q3 (same line); also Q4 "alimentos enlatados". |
| `firstAidKit` | 1 / household | Item official (Q3 "Estojo de primeiros socorros"); quantity app default. |
| `medication` | 1 / household | Item official (Q3 "Medicação habitual"); quantity app default. |
| `hygiene` | 1 / household | Item official (Q3 "Produtos de higiene pessoal"); quantity app default. |
| `clothes` | 1 / person | Item official (Q3 "Muda de roupa"); quantity app default (per person, following Q2 "adaptado às necessidades de cada pessoa"). |
| `radio` | 1 / household | Item official (Q3 "Rádio, lanterna e apito"); quantity app default. |
| `torch` | 1 / household | Item official (Q3, same line); quantity app default. |
| `whistle` | 1 / household | Item official (Q3, same line); quantity app default. |
| `powerBank` | 1 / household | Item official (Q3 "Powerbank para telemóvel"); quantity app default. |
| `contacts` | 1 / household | Item official (Q3 "Contacto de familiares e amigos"); quantity app default. |
| `documents` | 1 / household | Item official (Q3 "Cópia de documentos importantes"); quantity app default. |
| `cash` | 1 / household | Item official (Q3 "Dinheiro"); quantity app default. |
| `extinguisher` | 1 / household | Item **and** quantity official (Q4 "um extintor"). It belongs to the household reserve, not the backpack kit. |
| `source` | ANEPC, S1 URL, `pt.sourceTitle`, verified 2026-11-24 | — |

Labels follow the leaflet's wording ("Estojo de primeiros socorros", "Powerbank para telemóvel", and so on).

## Differences from the design canvas

The canvas assumed **3 L per person per day** and an **8-item** checklist. It names only two items: "Battery radio / Rádio a pilhas" and "Whistle / Apito". The owner needs to see these points:

| Canvas | Preset | Why |
|---|---|---|
| 3 L / person / day, presented under "Based on ANEPC guidance" | 3 L kept, but as an **app default** | ANEPC (S1) gives no per-person water figure. The onboarding and Settings copy must not imply that 3 L comes from ANEPC. |
| 7-day target | 7 kept (owner decision) | **ANEPC says 2–3 days** for the home reserve (Q4). The 7-day target goes beyond ANEPC; it is not the ANEPC figure. Owner may want copy such as "ANEPC recommends at least 2–3 days". |
| 8 essentials | **14** essentials | 10 kit lines in Q3 (water and food split into two target lines, radio/torch/whistle into three) plus the extinguisher from Q4. |
| Battery radio | **Changed** to "Radio / Rádio" | S1 says "Rádio", not battery radio. |
| Whistle | **Kept** | Q3. |
| (the six unnamed canvas items) | Cannot be compared one by one | The canvas never listed them. |
| — | **Added**: water, food, first-aid kit, usual medication, hygiene products, change of clothes, torch, phone power bank, family contacts, copies of documents, money, fire extinguisher | Q3 and Q4. |
| Source link `https://www.prociv.gov.pt` (placeholder) | S1 PDF URL | The `www` host reset every connection in testing; the apex host works. |
| "Not affiliated with ANEPC" | Kept (`pt.disclaimer`) | — |

S1 is the only ANEPC document of this kind found on prociv.gov.pt. It is an earthquake leaflet from 2018 (listed as 2019) and still the current one on the site. A newer national kit campaign may exist (the press reports one; S4 is EU-level), but none is published on prociv.gov.pt as of 24 Nov 2026. Re-check yearly.

## Go-bag kit (T35): re-verified 26 Nov 2026

Spec: [`design/go-bag.md`](design/go-bag.md) G 3.5. The bag checklist is `CountryPreset.kit`; its lines share ids and labels with `essentials`.

### Search for a newer or more specific ANEPC source

| # | Source | URL | Date / version | Result |
|---|---|---|---|---|
| S1 | "Sismos – Prepare-se e proteja-se" (ANPC with the Associação Portuguesa de Seguradores) | https://prociv.gov.pt/media/ovjbpe1c/sismos-prepare-se-e-proteja-se.pdf | Imprint "Novembro de 2018" | **Re-downloaded 26 Nov 2026: unchanged** (HTTP 200, 186,544 bytes, same as 24 Nov). Still the citizen preparedness leaflet linked from the ANEPC home page ("Sismos - Prepare-se e proteja-se", "Ler mais"). Quotes Q1–Q5 above re-checked against the text. |
| S2 | ANEPC home, site map, Documentação | https://prociv.gov.pt/pt/home/ , /pt/site-map/ , /pt/documentacao/ | read 26 Nov 2026 | No "kit de emergência", "mochila" or "plano familiar" page. Prevenção e Preparação lists Planeamento de emergência, Avaliação de riscos, Alerta e aviso, Apoio às populações, Programas e projetos (Aldeia Segura Pessoas Seguras, B-PREPARED); none carries a kit list (B-PREPARED and Avisos à população pages read: no kit or extinguisher text). |
| S5 | ANPC, "Dossier do Clube de Proteção Civil 2017" (subject "Educação para o Risco"; a school programme dossier) | https://prociv.gov.pt/media/2jkad3qf/dossier-do-clube-de-prote%C3%A7%C3%A3o-civil-2017.pdf | PDF created 13 Oct 2017 | Read (text extracted). §6.12 "Plano de Emergência Familiar" lists what a family plan covers, including: "“Kit de Emergência familiar” que deverá obedecer às particularidades da família não esquecendo o amiguinho de estimação." (*a family emergency kit that should suit the family's particular needs, not forgetting the pet*) and "Localização do extintor e da manta corta-fogo." (*where the fire extinguisher and the fire blanket are*). No kit contents list, no quantities. |
| — | Web search, `site:prociv.gov.pt "kit de emergência"` | — | 26 Nov 2026 | Returns S1 first; the other hits are technical notes (emergency lighting "kits", reception zones) with no household kit list. |
| — | Secondary sources (not used for any value) | DN, "'Kit' de 72 Horas: uma nova prioridade para as famílias portuguesas"; posters on sgifr.gov.pt (not ANEPC) | — | DN reports that the government is working with ANEPC on whether the kit lists need updating. No updated ANEPC list is published on prociv.gov.pt as of 26 Nov 2026. **Re-check when one appears.** |

**Conclusion:** S1 is still the current official ANEPC kit list. S5 is older, adds no items to the kit, and supports two side points (pets in the family kit; the extinguisher's location in the family plan).

### Kit list: ANEPC (S1 Q3) against the canvas and the home checklist

S1 Q3, verbatim: "No seu kit de emergência, deve incluir: • Estojo de primeiros socorros • Medicação habitual • Água e comida não perecível • Produtos de higiene pessoal • Muda de roupa • Rádio, lanterna e apito • Powerbank para telemóvel • Contacto de familiares e amigos • Cópia de documentos importantes • Dinheiro".

| Item (kit id) | In ANEPC (S1 Q3, verbatim; English) | Canvas go-bag list (11) | Home checklist (`pt.essentials`) | Action |
|---|---|---|---|---|
| `firstAidKit` | "Estojo de primeiros socorros" (*first-aid kit*) | First-aid kit | yes | **Keep** |
| `medication` | "Medicação habitual" (*usual medication*) | Usual medication | yes | **Keep** |
| water | "Água e comida não perecível" (*water and non-perishable food*) | tracked by the bag's water meter | yes (target line) | **Keep as the meter**, not a kit line |
| food | same line | tracked by the bag's food meter | yes (target line) | **Keep as the meter**, not a kit line |
| `hygiene` | "Produtos de higiene pessoal" (*personal hygiene products*) | "Hygiene items" | yes | **Rename** to "Personal hygiene products" |
| `clothes` | "Muda de roupa" (*change of clothes*) | Change of clothes | yes | **Keep**; 1 per person the bag is for (app default) |
| `radio` | "Rádio, lanterna e apito" (*radio, torch and whistle*) | "Battery radio" | yes ("Radio") | **Rename** to "Radio" (the source does not say battery) |
| `torch` | same line | "Torch with spare batteries" | yes | **Rename** to "Torch"; "spare batteries" is not in the source and is **removed** |
| `whistle` | same line | Whistle | yes | **Keep** |
| `powerBank` | "Powerbank para telemóvel" (*power bank for the mobile phone*) | Phone power bank | yes | **Keep** |
| `contacts` | "Contacto de familiares e amigos" (*contacts of family and friends*) | "Emergency contacts" | yes | **Rename** to "Family and friends' contacts" |
| `documents` | "Cópia de documentos importantes" (*copies of important documents*) | Copies of documents | yes | **Keep** ("Copies of important documents") |
| `cash` | "Dinheiro" (*money*) | "Cash in small notes and coins" | yes ("Cash") | **Rename** to "Cash"; "small notes and coins" is not in the source and is **removed** |
| `extinguisher` | Not in the kit. In the home reserve (S1 Q4): "Tenha em casa uma reserva de água e alimentos enlatados, para dois ou três dias, bem como um extintor" (*… as well as a fire extinguisher*); also S5 "Localização do extintor e da manta corta-fogo." | — | yes | **Keep in the home checklist** (owner decision Q21a: it is in the official source). **Not a kit line.** |
| fire blanket ("manta corta-fogo") | S5 only, as a location to know in the family plan, not as a supply to keep | — | no | **Not added** (no supply instruction in the source); owner may decide |

Result: the kit is **11 lines, all from S1 Q3**, with no MyPrepstock additions; five canvas labels are renamed to the source wording and two invented qualifiers are removed. Nothing is added beyond the source. Labels reuse `presets:essentials.<id>.label` in every locale.

### Quantities

| Figure | ANEPC | MyPrepstock | Match? |
|---|---|---|---|
| Water per person per day | **none given** in S1 or S5 | 3 L (app default, §4.3) | Not an ANEPC figure; copy must not say it is |
| Kit duration | S1 Q1: "nas primeiras horas ou dias" (*in the first hours or days*); home reserve S1 Q4: "para dois ou três dias" (*for two or three days*) | bag default 72 h | Consistent with the upper end of "dois ou três dias" (that phrase is about the home reserve); 72 h is an **app default**, also the EU 72-hour figure (S4, secondary) |
| Item quantities | none (except "um extintor", home reserve) | 1 per bag; clothes 1 per person of the bag | App defaults |
| Pets | S5: the family kit should not forget the pet | "Include pets" off by default (owner decision Q19) | Owner's choice; the switch is one tap away in Bag setup |

### `pt.kit` provenance

Each kit line uses the same `official` provenance as its `essentials` entry (S1 Q3 quote); quantities use the `appDefault` notes above, with `clothes` reading "1 per person the bag is for". The kit source link in Bag setup is S1's URL. The custom preset's `kit` is its six linked essentials, all `appDefault`.

## "Other / custom" preset

`custom.ts`: `countryCode: null`, `source: null`, no disclaimer, 3000 ml, 7 days. Eight neutral items: water, food, first-aid kit, usual medication, torch, radio, hygiene products, copies of documents. All are app defaults, with no official claim.

### Countries of the new languages (T31)

The app speaks ten languages (architecture §14.1), but Portugal is still the only researched country. A Spanish, French, German, Italian, Polish, Russian, Japanese or Chinese device, like any device outside Portugal, starts with **Other / custom** (`defaultsFromLocale` in `data/seed.ts`: region `PT` → `pt`, anything else → `custom`). The language and the country are independent: a German speaker in Portugal gets German text and the Portugal preset. No country preset is added for a language until its official guidance has been read and recorded here with verbatim quotes, as for Portugal; the preset texts (`presets:<id>.*`) then go into every locale.

## How to add a country

1. Create `app/src/presets/<id>.ts`, where `<id>` is the lower-case ISO 3166-1 alpha-2 code. Default-export a `PresetDefinition` (`{ preset, provenance }`); copy `pt.ts` as a template. `index.ts` registers it automatically through `import.meta.glob`, with no other code changes.
2. Reuse the shared essential ids (`radio`, `torch`, …) and their `essentials.<id>.label` strings where the meaning is the same. Add new ids with labels in **every** locale.
3. Add `<id>.name`, and if the preset cites a source, `<id>.basedOn`, `<id>.disclaimer` and `<id>.sourceTitle`, to every `presets.json` (all ten locales: add it to `en` and `pt-PT`, translate it where a locale is translated, and run `npm run i18n:placeholders` for the untranslated placeholder locales, architecture §14.5).
4. Record every value's provenance in the file and in a section of this document with verbatim quotes. Never mark a value `official` without having read the source.
5. Run the schema test.
