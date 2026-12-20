// A fake payment provider for the demo.
// slowFirstResponses makes the first N calls take longer than the caller's timeout,
// but the charge still goes through on the provider side. This mimics a real provider under load.

class Gateway {
  constructor({ slowFirstResponses = 0 } = {}) {
    this.charges = [];
    this.slowFirstResponses = slowFirstResponses;
    this.calls = 0;
  }

  async charge({ orderId, amountCents }) {
    this.calls += 1;
    // The charge is recorded even when the response is slow.
    this.charges.push({ orderId, amountCents });
    if (this.calls <= this.slowFirstResponses) {
      const error = new Error('provider timed out');
      error.code = 'TIMEOUT';
      throw error;
    }
    return { ok: true, chargeId: 'ch_' + this.charges.length };
  }
}

module.exports = { Gateway };
