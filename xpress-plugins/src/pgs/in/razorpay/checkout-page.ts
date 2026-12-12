function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

function scriptJson(value: unknown): string {
    return JSON.stringify(value).replace(/</g, '\\u003c')
}

export function renderCheckoutPage(input: {
    keyId: string
    razorpayOrder: { id: string; amount: number; currency: string }
    orderId: string
    siteId: string
    customer: { name: string; email: string; phone: string }
    storeName: string
    themeColor: string
    callbackUrl: string
    cancelUrl: string
}): string {
    const storeName = escapeHtml(input.storeName)
    const themeColor = escapeHtml(input.themeColor)
    const callbackUrl = scriptJson(input.callbackUrl)
    const cancelUrl = scriptJson(input.cancelUrl)
    const razorpayOrder = scriptJson(input.razorpayOrder)
    const orderData = scriptJson({
        orderId: input.orderId,
        siteId: input.siteId,
        customer: input.customer,
    })
    const keyId = scriptJson(input.keyId)

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Complete Payment</title>
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .payment-container {
            background: white;
            border-radius: 20px;
            padding: 40px;
            text-align: center;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            max-width: 400px;
            width: 100%;
        }
        .logo { font-size: 48px; margin-bottom: 20px; }
        h1 { color: #333; margin-bottom: 30px; font-size: 24px; }
        .loading { display: block; }
        .error { display: none; color: #e74c3c; margin-top: 20px; }
        .spinner {
            border: 4px solid #f3f3f3;
            border-top: 4px solid ${themeColor};
            border-radius: 50%;
            width: 40px;
            height: 40px;
            animation: spin 1s linear infinite;
            margin: 0 auto 20px;
        }
        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
    </style>
</head>
<body>
    <div class="payment-container">
        <div class="logo">💳</div>
        <h1>Complete Payment</h1>
        <div class="loading" id="loading">
            <div class="spinner"></div>
            <p>Redirecting to payment...</p>
        </div>
        <div class="error" id="error">
            <p id="error-message"></p>
        </div>
    </div>
    <script>
        const razorpayOrder = ${razorpayOrder};
        const orderData = ${orderData};
        const callbackUrl = ${callbackUrl};
        const cancelUrl = ${cancelUrl};
        const keyId = ${keyId};

        function showError(message) {
            document.getElementById('error-message').textContent = message;
            document.getElementById('error').style.display = 'block';
            document.getElementById('loading').style.display = 'none';
        }

        function hideLoading() {
            document.getElementById('loading').style.display = 'none';
        }

        function initiatePayment() {
            const options = {
                key: keyId,
                amount: razorpayOrder.amount,
                currency: razorpayOrder.currency,
                name: ${scriptJson(input.storeName)},
                description: 'Order Payment - ' + orderData.orderId,
                order_id: razorpayOrder.id,
                handler: function (response) {
                    const url = new URL(callbackUrl);
                    url.searchParams.set('razorpay_order_id', response.razorpay_order_id);
                    url.searchParams.set('razorpay_payment_id', response.razorpay_payment_id);
                    url.searchParams.set('razorpay_signature', response.razorpay_signature);
                    window.location.replace(url.toString());
                },
                prefill: {
                    name: orderData.customer.name,
                    email: orderData.customer.email,
                    contact: orderData.customer.phone
                },
                notes: {
                    orderId: orderData.orderId,
                    siteId: orderData.siteId
                },
                theme: {
                    color: ${scriptJson(input.themeColor)}
                },
                modal: {
                    ondismiss: function () {
                        hideLoading();
                        window.location.replace(cancelUrl);
                    }
                }
            };

            const rzp = new Razorpay(options);
            rzp.open();
        }

        setTimeout(initiatePayment, 2000);
    </script>
</body>
</html>`
}

export function renderPaymentMessage(title: string, body: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f6f7f9; color: #1c1c1e; display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; padding: 24px; }
        .card { background: white; border-radius: 16px; padding: 28px; max-width: 420px; width: 100%; box-shadow: 0 8px 30px rgba(0,0,0,0.08); }
        h1 { font-size: 22px; margin: 0 0 8px; }
        p { margin: 0; color: #4b4b4f; line-height: 1.5; }
    </style>
</head>
<body>
    <div class="card">
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(body)}</p>
    </div>
</body>
</html>`
}
