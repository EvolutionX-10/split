# Portable ledger rules, version 1

This specification and [`fixtures/ledger-v1.json`](../fixtures/ledger-v1.json) establish
language-neutral examples for the current financial rules. The TypeScript calculator
and the [Swift/Kotlin libraries](../packages/README.md) consume the same JSON file.
The native modules provide local calculation/date behavior; mobile UI, a completed
public API and device performance remain separate work. See the [native plan](native-apps-plan.md).

## Portable values

- Currency is `INR`, with two fractional decimal digits. `amountMinor` is an ASCII
  base-10 integer **string**, such as `"1"` for one paise or `"1001"` for ₹10.01.
  Canonical strings are `"0"` or a nonzero digit followed by digits: no sign, whitespace,
  decimal point, exponent, grouping, or leading zeroes. A positive expense ranges from
  `"1"` through `"9999999999"` inclusive. An individual share can be zero.
- `basisPoints` is a JSON integer from 0 through 10,000; 3,333 means 33.33%. All
  percentage weights must total 10,000 exactly. Do not parse locale-formatted values
  or round a binary floating-point currency amount into this representation.
- A split contains 1–100 distinct, nonempty `userId` values. IDs identify accounts;
  comparison does not trim, case-fold, normalize, or localize them. Authorization and
  membership are server responsibilities beyond this calculation corpus.
- `splitType` is `equal`, `percentage`, or `exact`. Canonical inputs use only `userId`
  for equal splits, `userId` plus `basisPoints` for percentage splits, and `userId` plus
  explicit `amountMinor` for exact splits. In particular, an exact zero is `"0"`.
  The older calculator's omitted-zero defaults do not relax a strict API validator.

Swift should use checked `Int64` operations, and Kotlin checked `Long` operations, within
these bounds. TypeScript uses checked safe integers. A percentage product is at most
9,999,999,999 × 10,000 = 99,999,999,990,000, below both the JavaScript safe-integer limit
and the signed 64-bit limit. Public aggregate helpers also enforce the backend's signed
safe-integer bound, ±9,007,199,254,740,991. Detect overflow when aggregating larger ledgers; do not
convert an unsafe result into a rounded amount. This file specifies individual split
allocation, not unbounded aggregate storage or a native-language numeric library.

## Allocation and order

Exact splits preserve every supplied share and require the shares to sum to the expense
exactly. A missing or extra paise is a validation error; there is no tolerance.

For equal/percentage splits, let `T` be the positive total in minor units. Equal weights
are all 1, with denominator equal to the participant count. Percentage weights use
their integer basis points and denominator 10,000. For each participant:

1. Calculate the integer product `T × weight`.
2. Assign its quotient rounded down after division by the denominator.
3. Retain the integer remainder from that division.
4. Give one extra minor unit to each of the first `T − sum(quotients)` participants
   ranked by descending remainder, breaking ties by ascending ID order below.

The output remains in the **original input participant order**, regardless of the
temporary remainder ranking. Thus reordering inputs changes output positions, but not
which ID receives a remainder. Zero shares are permitted and are not dropped.

### UTF-16 ID tie order

Compare IDs lexicographically by unsigned **UTF-16 code units**. At the first differing
code unit, the smaller value sorts first; if one sequence is a prefix, the shorter
sequence sorts first. Do not substitute Unicode-scalar, grapheme, locale, or display-name
ordering. Key maps/sets and duplicate detection by the same exact ID sequence; visually
equivalent composed/decomposed spellings remain different IDs. Swift ports must compare the strings' UTF-16 sequences explicitly rather than
assuming the default `String` ordering matches this rule.

The Unicode fixture deliberately compares `user-U+E000` with `user-U+10000`. Their common
`user-` prefix is identical. U+10000 encodes as `D800 DC00`, so it sorts before U+E000's
`E000` and receives the one-paise remainder. Scalar-number ordering would incorrectly
award that paise to U+E000. The JSON uses escaped characters so both IDs are unambiguous. A separate composed versus
decomposed accent fixture checks that ID equality is not normalized either.

The maximum percentage fixture is also independently checkable: for total 9,999,999,999,
weight 3,333 has quotient 3,332,999,999 and remainder 6,667. Weight 6,667 has quotient
6,666,999,999 and remainder 3,333. One paise remains, so the first final share is
3,333,000,000 and the second is 6,666,999,999.

## Instants and report days

An instant is not a device-local calendar string. The canonical version-1 request
representation is UTC with exactly three fractional digits:
`YYYY-MM-DDTHH:mm:ss.SSSZ`. For example, `2026-11-30T18:30:00.123Z` preserves millisecond 123. Existing domain validation bounds UTC years to 1000–9999; four-digit syntax alone
is not sufficient validation. Native serializers must make the same precision explicit instead of relying on
platform default date codecs or silently changing the instant's precision on retry.

The `instantCases` group tests **normalization before that request boundary**, using
the existing explicit-instant parser and report-date helper. Inputs with `+05:30` and
`-05:00` offsets intentionally normalize to the same canonical UTC millisecond instant.
They are not examples of offset-bearing requests that a stricter v1 transport must
accept. Offset-free local text is rejected rather than interpreted in the server's
timezone. Arbitrary sub-millisecond input/rounding is outside this corpus.

Report days use `Asia/Kolkata`, independently of the device/server timezone. In these
fixtures, `18:29:59.999Z` is the last millisecond of 30 November, while `18:30:00.000Z`
belongs to 1 December. A report day is a date label, not another instant to convert to
the viewer's timezone. Existing device-local entry and DST behavior remains defined by
`src/lib/dates.ts` and its dedicated date tests; native date pickers must resolve an
entered wall time to the intended instant before canonical serialization.

## Corpus structure and validation

The JSON file has a `specVersion`, currency, limits, reporting zone, 20 `splitCases`,
and five `instantCases`. Every case has a stable `id`, an input, and a literal expected
result. Expected shares and times were written as fixed constants and reviewed using
the arithmetic and boundary explanations above; consumers must not generate expected
outputs by running the implementation under test.

Successful split results contain ordered `{userId, amountMinor}` shares. Rejections
identify the calculation field (`amount`, `members`, or `splits`) without coupling
consumers to English error messages. Where present, `remaining` is a signed integer
string with unit `minor` or `basisPoints`: positive means unallocated, negative means
overallocated. This test representation is not an HTTP error envelope or localization
contract. Full request-schema, authorization, receipt, and compatibility tests remain
the responsibility of their corresponding adapters/services.

Run `bun test tests/ledger-spec.test.ts` without a database. The Bun consumer translates
portable minor units/basis points into the existing calculator's decimal-text inputs,
then compares actual allocations and date normalization against the JSON constants.
It neither changes that algorithm nor treats the adapter as the source of expectations.
The Swift/Kotlin consumers load this exact file and compare the same ordered results.
Their typed cores enforce strict required split values; they do not relax the existing
web calculator's legacy payload/receipt normalization. Additional vectors should retain
existing IDs/results; a deliberate rule
change needs a reviewed new specification/fixture version and an old-client/queue
compatibility decision before deployment.
