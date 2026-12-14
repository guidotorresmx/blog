---
title: "CORS Without the Headache: A Minimal, Complete Guide"
date: 2026-12-14 03:30:00
tags:
  - cors
  - http
  - web
  - security
  - fastapi
  - backend
categories:
  - web
  - backend
---

If you've ever built a frontend and an API at the same time, you've definitely hit that angry red wall in DevTools:

> `Access to fetch at 'https://api.example.com' from origin 'http://localhost:3000' has been blocked by CORS policy`

And then you test the exact same endpoint with `curl` or Postman and it works without a single complaint. Maddening, right?

Here is the whole story of **CORS (Cross-Origin Resource Sharing)** in plain English — no spec jargon, nothing important left out.

---

## 1. First: What's an "Origin"?

An **origin** is just three things glued together:

```text
scheme (protocol) + host (domain) + port
```

If **even one** of those three differs between the page making the request and the URL being called, it's **cross-origin**:

| Page Origin | Request URL | Same Origin? | Why |
| --- | --- | --- | --- |
| `https://guidotorres.mx` | `https://guidotorres.mx/api/notes` | Yes | Exact same trio |
| `https://guidotorres.mx` | `http://guidotorres.mx/api/notes` | **No** | Different protocol (`https` vs `http`) |
| `https://guidotorres.mx` | `https://api.guidotorres.mx/notes` | **No** | Different host/subdomain |
| `http://localhost:3000` | `http://localhost:8000/notes` | **No** | Different port (`3000` vs `8000`) |

---

## 2. The #1 Thing People Get Wrong

**CORS is enforced by your browser, not by your server.**

Your browser ships with a built-in rule called the **Same-Origin Policy (SOP)**. By default, JavaScript running on `evil-site.com` is NOT allowed to read responses from `your-bank.com` — even though your browser already has your bank session cookies.

CORS is simply the **permission slip** a server hands back in HTTP response headers saying: *"Relax, browser — `https://www.guidotorres.mx` is allowed to read this response."*

That's why `curl`, Python `requests`, and Postman never care about CORS. They aren't browsers holding someone's logged-in session cookies.

---

## 3. Simple Requests vs. Preflight (`OPTIONS`)

Not every cross-origin call behaves the same way. Your browser splits them into two buckets:

### Bucket A: "Simple" requests
`GET`, `HEAD`, or `POST` with boring, classic headers and one of three content types (`text/plain`, `application/x-www-form-urlencoded`, or `multipart/form-data`).

The browser sends the request straight away, looks at the response's `Access-Control-Allow-Origin` header, and either hands the body to your JS or blocks it.

### Bucket B: Everything else (the Preflight)
The moment your request does anything "modern" — like:
- `PUT`, `PATCH`, or `DELETE`
- `Content-Type: application/json` (or `application/x-protobuf`!)
- Custom headers like `Authorization: Bearer ...` or `X-API-Key`

…the browser pauses and sends a **preflight `OPTIONS` request** first. Think of it as knocking on the door before walking in:

```http
OPTIONS /api/items HTTP/1.1
Origin: https://www.guidotorres.mx
Access-Control-Request-Method: POST
Access-Control-Request-Headers: authorization, content-type
```

If the server replies `200`/`204` with the right `Access-Control-Allow-*` headers, the browser sends the real `POST`. If not, the real request never even leaves the browser.

---

## 4. The 5 Headers That Do 99% of the Work

You only need to know five response headers (plus one bonus):

1. **`Access-Control-Allow-Origin`**
   Who is allowed to read the response. Either a single exact origin (`https://www.guidotorres.mx`) or `*` for totally public APIs.
2. **`Access-Control-Allow-Methods`**
   Which HTTP verbs are allowed on preflight (`GET, POST, PUT, DELETE, OPTIONS`).
3. **`Access-Control-Allow-Headers`**
   Which non-simple request headers are allowed (`Authorization, Content-Type`).
4. **`Access-Control-Allow-Credentials: true`**
   Required if your frontend sends cookies or auth credentials (`fetch(url, { credentials: "include" })`).
   **Classic trap:** when this is `true`, `Access-Control-Allow-Origin` **cannot** be `*` — it *must* echo the exact allowed origin!
5. **`Access-Control-Max-Age`**
   How many seconds the browser can cache the preflight answer (e.g. `600` = 10 minutes), so it doesn't spam `OPTIONS` before every single click.

*(Bonus: **`Access-Control-Expose-Headers`** lets your frontend JS read custom response headers like `X-Request-Id` or `Content-Disposition` that the browser otherwise hides.)*

---

## 5. Minimal Working Configs

### FastAPI (Python)

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://www.guidotorres.mx",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)
```

### Nginx (Reverse Proxy)

```nginx
add_header Access-Control-Allow-Origin "https://www.guidotorres.mx" always;
add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;
add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
add_header Access-Control-Allow-Credentials "true" always;

if ($request_method = OPTIONS) {
    return 204;
}
```

*(Notice the `always` flag in Nginx — without it, `4xx`/`5xx` error responses skip the CORS headers and show up in DevTools as fake "CORS errors"!)*

---

## 6. 30-Second Debugging Checklist

When CORS breaks in real life, it's almost always one of these four things:

1. **You mixed `credentials: "include"` with `Access-Control-Allow-Origin: *`.** Echo the exact origin instead.
2. **Your backend threw a `500` crash before the CORS middleware ran.** Check the Network tab status code — fix the server crash and the "CORS error" disappears.
3. **Trailing slash mismatch.** An origin never has a trailing slash: it's `https://www.guidotorres.mx`, **not** `https://www.guidotorres.mx/`.
4. **Duplicate headers.** Both Nginx and FastAPI added `Access-Control-Allow-Origin`, producing `"https://a.com, https://a.com"` — browsers reject duplicate values. Pick **one** layer to own CORS.

That's genuinely all there is to CORS. Keep those five headers and the preflight knock-first rule in your head and it stops feeling like black magic forever.
