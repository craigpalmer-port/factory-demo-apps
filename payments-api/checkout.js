// Checkout handler for payments-api.

async function checkout(gateway, order, { maxAttempts = 3 } = {}) {
  if (!order || !order.id || !Number.isInteger(order.amountCents) || order.amountCents <= 0) {
    throw new Error('invalid order');
  }
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await gateway.charge({
        orderId: order.id,
        amountCents: order.amountCents,
      });
    } catch (error) {
      lastError = error;
      if (error.code !== 'TIMEOUT') throw error;
      // On a timeout, try again.
    }
  }
  throw lastError;
}

module.exports = { checkout };
