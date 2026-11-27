# Open Food Facts fixtures (T15)

Real response bodies from the Open Food Facts **staging** server
(`https://world.openfoodfacts.net`, basic auth `off:off`), recorded on 24 Nov 2026 with the
`MyPrepstock/0.1.0 (hello@myprepstock.com)` User-Agent. Tests replay them through a fake
`OffHttp`; no test touches the network. Data © Open Food Facts contributors, ODbL 1.0.

| File                        | Barcode       | HTTP | What it covers                                                                                       |
| --------------------------- | ------------- | ---- | ---------------------------------------------------------------------------------------------------- |
| `found-tuna-pt.json`        | 5601029004014 | 200  | Portuguese product (Bom Petisco tuna), `lc=pt`; `nutrition` with packaging kcal 197 per 100 g; 120 g |
| `found-water-pt.json`       | 5604172000353 | 200  | Portuguese water (Monchique, 5 l); `en:waters`; `nutrition` without energy                           |
| `found-sparse-nutella.json` | 3017620422003 | 200  | Sparse staging record: empty `quantity`, no `product_quantity`, no nutrition, `lang: fr`             |
| `not-found.json`            | 5601045000106 | 404  | Not found (body still JSON)                                                                          |
| `found-tostas-continente.json` | 5601312178866 | 200 | **Not recorded:** the owner's product (26 Nov 2026), "Tostas de trigo", Continente, with no quantity and no nutrition, in the shape of `found-sparse-nutella.json` |
| `found-water-multipack.json` | 5601045399991 | 200 | **Not recorded:** `found-water-pt.json` with the listing of a six-bottle water pack (`quantity` "6 x 1,5 l", `product_quantity` 9000 ml), the shape the owner reported (label check, rule R3) |

Request used (production uses `https://world.openfoodfacts.org`):

```
GET /api/v3.6/product/{barcode}.json?fields=code,product_name,brands,quantity,product_quantity,product_quantity_unit,nutrition,categories_tags,lang&lc={en|pt}
```

`found-sparse-nutella.json` was recorded with `nutriments` in place of `nutrition` in `fields`
(see below); the rest of its body is the same shape.

## v3.6 response shape

Found (HTTP 200):

```jsonc
{
  "code": "5601029004014",
  "status": "success",                       // "failure" when not found
  "result": { "id": "product_found", "name": "Product found", "lc_name": "Produto encontrado" },
  "errors": [], "warnings": [],
  "product": {                               // only the requested fields; absent ones are omitted
    "code": "5601029004014",
    "product_name": "atum em posta em óleo vegetal",  // may be missing or ""
    "brands": "Bom Petisco",                 // comma-separated; may be missing
    "quantity": "120 g (78 g)",              // label text; may be ""
    "product_quantity": 120,                 // number (sometimes 120.0); may be missing
    "product_quantity_unit": "g",            // "g" | "ml" (seen); may be missing
    "categories_tags": ["en:seafood", "...", "en:canned-tunas"],  // may hold non-en tags
    "lang": "pt",
    "nutrition": {
      "aggregated_set": {
        "per": "100g",                       // "100g" | "100ml" | "serving"
        "preparation": "as_sold",            // or "prepared"
        "nutrients": {
          "energy-kcal": { "value": 197, "unit": "kcal", "source": "packaging", ... },
          "...": {}                          // some entries have "source": "estimate"
        }
      },
      "input_sets": [ ... ]                  // per source; not used
    }
  }
}
```

Not found (HTTP **404**, JSON body):

```json
{
  "code": "5601045000106",
  "status": "failure",
  "result": { "id": "product_not_found", "name": "Product not found" },
  "errors": [
    {
      "message": { "id": "product_not_found" },
      "field": { "id": "code", "value": "5601045000106" },
      "impact": { "id": "failure" }
    }
  ],
  "warnings": []
}
```

## Differences from the architecture spec (§10.2)

- **`nutriments` is gone in v3.5+.** API v3.5 (product schema 1003) replaced it with
  `nutrition` (`aggregated_set` + `input_sets`). Asking v3.6 for `nutriments` returns nothing or `{}`
  (seen on staging). The client therefore requests `nutrition` and reads
  `nutrition.aggregated_set.nutrients['energy-kcal'].value` when `per` is `100g`/`100ml`,
  `preparation` is `as_sold` and the value is not an estimate; it still accepts a legacy
  `nutriments['energy-kcal_100g']` if a server returns one. Source:
  `docs/api/ref-api-and-product-schema-change-log.md` and `lib/ProductOpener/ProductSchemaChanges.pm`
  in `openfoodfacts/openfoodfacts-server` (main, 24 Nov 2026).
- Responses carry `access-control-allow-origin: *`, so the PWA `fetch` works cross-origin; the
  staging basic-auth header is allowed by CORS too. No `Set-Cookie` was seen on reads.
- 429 / 503 bodies were not recorded (not provoked on purpose); tests synthesise them.

## Q16: `app_name` / `app_version` on reads

The API docs (`docs/api/index.md`, section "Authentication") ask for a custom User-Agent
`AppName/Version (ContactEmail)` and say reads need nothing else. They ask for `app_name`,
`app_version` and `app_uuid` **in write queries** only. Nothing documents these parameters as
identification for reads. The PWA still sends `app_name` and `app_version` (never `app_uuid`, which
is a per-user id); whether Open Food Facts counts them for reads remains unconfirmed and would need
asking on their #API channel.
