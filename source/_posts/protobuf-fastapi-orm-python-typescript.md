---
title: "Protobuf in Practice: FastAPI, ORM, Python, and TypeScript Interop"
date: 2026-12-14 03:55:00
tags:
  - protobuf
  - fastapi
  - python
  - typescript
  - orm
  - sqlalchemy
  - api
categories:
  - backend
  - architecture
---

JSON is awesome — until your backend is in Python, your frontend is in TypeScript, and six months later somebody renames `price_mxn` to `price` in an endpoint and quietly breaks three views in production.

That's where **Protocol Buffers (Protobuf)** shines. Instead of hoping your Python Pydantic models and your TypeScript interfaces stay in sync by sheer willpower, you write **one tiny `.proto` file** and generate strongly typed code for every language in your stack — plus you get compact, fast binary payloads on the wire.

Let's walk through a real, end-to-end setup connecting **Protobuf → SQLAlchemy ORM → FastAPI (Python) → TypeScript**, without getting lost in enterprise boilerplate.

---

## 1. What Protobuf Actually Is (No Buzzwords)

Protobuf is two things:
1. **A schema language (`.proto`)** where you define your data shapes once.
2. **A tiny binary wire format** where fields are identified by **numbers** (`1`, `2`, `3`) instead of repeating string keys like `"property_address"` on every object in an array.

Because field numbers — not names — go over the wire:
- Payloads are usually **3–5× smaller** than JSON and parse way faster.
- You can rename a field later without breaking older clients (just **never reuse** a deleted field number!).

---

## 2. One Contract to Rule Them All (`proto/listing.proto`)

Suppose we have a real estate / auction listings API. Here's our single source of truth:

```protobuf
syntax = "proto3";

package listings.v1;

enum ListingStatus {
  LISTING_STATUS_UNSPECIFIED = 0;
  LISTING_STATUS_UPCOMING = 1;
  LISTING_STATUS_RELISTED = 2;
  LISTING_STATUS_SOLD = 3;
}

message Listing {
  int64 id = 1;
  string title = 2;
  string address = 3;
  int64 price_cents = 4;      // integers beat floats for money
  ListingStatus status = 5;
  repeated string tags = 6;
}

message CreateListingRequest {
  string title = 1;
  string address = 2;
  int64 price_cents = 3;
  ListingStatus status = 4;
  repeated string tags = 5;
}

message ListingList {
  repeated Listing items = 1;
}
```

A couple of practical `proto3` habits worth keeping:
- Always make enum value `0` an `*_UNSPECIFIED` default (in proto3, missing fields default to `0`).
- Store money as integer `cents` (`int64`) instead of `float`/`double` so rounding gremlins never sneak in.

---

## 3. Generate Python & TypeScript Types

Instead of hand-writing classes in two languages, let `protoc` spit them out for you:

```bash
# Python classes + .pyi typing stubs (so mypy / IDE autocomplete actually works!)
protoc -I=proto \
  --python_out=backend/gen \
  --pyi_out=backend/gen \
  proto/listing.proto

# TypeScript interfaces + encode/decode helpers using ts-proto
protoc -I=proto \
  --plugin=./frontend/node_modules/.bin/protoc-gen-ts_proto \
  --ts_proto_out=frontend/src/gen \
  --ts_proto_opt=esModuleInterop=true \
  proto/listing.proto
```

*(Side note: if you ever tire of `protoc` flags, check out `buf` — it wraps this whole command in a tiny `buf.gen.yaml`.)*

---

## 4. Keep Your ORM and Your Protobuf Separate!

Here's the mistake almost everyone makes on day one: trying to cram SQLAlchemy ORM models and Protobuf messages into the same class. Don't do it!

- **SQLAlchemy ORM** owns your database tables, relationships, indexes, and migrations.
- **Protobuf** owns what crosses the network.
- A **5-line mapper** connects the two so changing a DB column never leaks straight onto the wire.

```python
# backend/models.py
from sqlalchemy import BigInteger, Integer, JSON, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class ListingRow(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    address: Mapped[str] = mapped_column(String(300), nullable=False)
    price_cents: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
```

Now the tiny mapper (`backend/mappers.py`):

```python
from gen import listing_pb2 as pb
from models import ListingRow


def orm_to_proto(row: ListingRow) -> pb.Listing:
    return pb.Listing(
        id=row.id,
        title=row.title,
        address=row.address,
        price_cents=row.price_cents,
        status=row.status,
        tags=row.tags or [],
    )


def proto_to_orm(req: pb.CreateListingRequest) -> ListingRow:
    return ListingRow(
        title=req.title,
        address=req.address,
        price_cents=req.price_cents,
        status=int(req.status) or pb.LISTING_STATUS_UPCOMING,
        tags=list(req.tags),
    )
```

Boring? Yes. Easy to read, test, and refactor at 2 a.m.? **100%.**

---

## 5. FastAPI Serving (and Receiving) Protobuf

FastAPI defaults to JSON + Pydantic, which is great — and it's also super chill about raw binary bodies and responses. Better yet, with `google.protobuf.json_format`, you can support **both** binary Protobuf and JSON from the exact same `.proto` message (handy when you want to peek at an endpoint with `curl`):

```python
# backend/main.py
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from google.protobuf.json_format import MessageToJson
from google.protobuf.message import DecodeError
from sqlalchemy import select
from sqlalchemy.orm import Session

from db import get_db
from gen import listing_pb2 as pb
from mappers import orm_to_proto, proto_to_orm
from models import ListingRow

PROTO_MIME = "application/x-protobuf"

app = FastAPI()

# Remember CORS! `application/x-protobuf` is not a "simple" Content-Type,
# so browsers will send an OPTIONS preflight first.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://www.guidotorres.mx", "http://localhost:5173"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization"],
)


def proto_response(msg, request: Request) -> Response:
    if PROTO_MIME in request.headers.get("accept", ""):
        return Response(content=msg.SerializeToString(), media_type=PROTO_MIME)
    # Friendly JSON fallback for quick curl/browser debugging
    return Response(
        content=MessageToJson(msg, preserving_proto_field_name=True),
        media_type="application/json",
    )


@app.get("/api/listings")
def list_listings(request: Request, db: Session = Depends(get_db)) -> Response:
    rows = db.scalars(select(ListingRow).order_by(ListingRow.id.desc())).all()
    payload = pb.ListingList(items=[orm_to_proto(r) for r in rows])
    return proto_response(payload, request)


@app.post("/api/listings", status_code=201)
async def create_listing(request: Request, db: Session = Depends(get_db)) -> Response:
    raw = await request.body()
    req_msg = pb.CreateListingRequest()
    try:
        req_msg.ParseFromString(raw)
    except DecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid protobuf payload") from exc

    if not req_msg.title.strip():
        raise HTTPException(status_code=422, detail="title is required")

    row = proto_to_orm(req_msg)
    db.add(row)
    db.commit()
    db.refresh(row)

    return proto_response(orm_to_proto(row), request)
```

Notice that `CORSMiddleware` detail! Because `Content-Type: application/x-protobuf` isn't a classic simple form type, browsers trigger a CORS preflight before sending the request (see [CORS Without the Headache](/blog/2026/12/14/cors-minimal-guide/) if you want the quick refresher).

---

## 6. TypeScript Client Interop

On the frontend, `ts-proto` gives you plain TypeScript objects with `.encode()` and `.decode()` — no awkward Java-style getters like `msg.getTitle()`. Calling our FastAPI backend looks like this:

```ts
// frontend/src/api/listings.ts
import {
  CreateListingRequest,
  Listing,
  ListingList,
  ListingStatus,
} from "../gen/listing";

const API_BASE = "https://api.guidotorres.mx";
const PROTO_MIME = "application/x-protobuf";

export async function fetchListings(): Promise<Listing[]> {
  const res = await fetch(`${API_BASE}/api/listings`, {
    headers: { Accept: PROTO_MIME },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const bytes = new Uint8Array(await res.arrayBuffer());
  const decoded = ListingList.decode(bytes);
  return decoded.items;
}

export async function createListing(
  input: Omit<CreateListingRequest, "status"> & { status?: ListingStatus }
): Promise<Listing> {
  const body = CreateListingRequest.encode({
    title: input.title,
    address: input.address,
    priceCents: input.priceCents,
    status: input.status ?? ListingStatus.LISTING_STATUS_UPCOMING,
    tags: input.tags,
  }).finish();

  const res = await fetch(`${API_BASE}/api/listings`, {
    method: "POST",
    headers: {
      "Content-Type": PROTO_MIME,
      Accept: PROTO_MIME,
    },
    body,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const bytes = new Uint8Array(await res.arrayBuffer());
  return Listing.decode(bytes);
}
```

And if someone changes `price_cents` in `listing.proto` and regenerates code, **TypeScript immediately flags every broken call site at compile time** and **mypy flags every broken mapper on the Python side**. No silent runtime `undefined` surprises.

---

## 7. Quick Sanity Check: When to Use Protobuf (and When Not To)

**Use Protobuf when:**
- Multiple languages talk to each other (Python + TypeScript + Go + C++).
- You want a rock-solid, versionable contract that catches drift at compile time.
- You're pushing big arrays, telemetry, or mobile payloads where payload size and parse speed matter (or you're moving to gRPC / ConnectRPC).

**Skip Protobuf when:**
- It's a quick internal prototype or tiny 3-endpoint CRUD app where FastAPI's built-in Pydantic + OpenAPI (`openapi-typescript`) already gets you 90% of the type safety with zero codegen tooling.

Start simple, keep your ORM and wire models cleanly separated, and let `protoc` be the referee between Python and TypeScript.
