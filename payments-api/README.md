# payments-api

Small demo service that takes a checkout and charges a payment provider.

- `gateway.js`: a fake payment provider. It can be slow, and it records every charge.
- `checkout.js`: the checkout handler. It charges the provider and retries when the provider times out.
- `tests.js`: run with `node tests.js`.

Owner: payments team. Used by the checkout page. Not a real service: this is demo code.
