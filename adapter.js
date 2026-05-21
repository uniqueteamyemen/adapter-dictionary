const axios = require('axios');
const express = require('express');
const app = express();
app.use(express.json());

const PAYLOCK_CORE_URL = process.env.PAYLOCK_CORE_URL || 'https://paylock-core-production.up.railway.app';
const API_KEY = process.env.API_KEY || 'test-key';

const sessionMap = new Map();

app.post('/create-session', async (req, res) => {
    const { orderId, amount } = req.body;
    try {
        const response = await axios.post(
            \/v1/session,
            {
                service_id: orderId,
                device_id: 'vendure-web',
                constraints: { amount },
            },
            {
                headers: { 'x-api-key': API_KEY, 'Content-Type': 'application/json' },
                timeout: 10000,
            }
        );
        const h0 = response.data.h0;
        if (!h0) throw new Error('PayLock Core did not return h0');
        sessionMap.set(orderId, h0);
        res.status(200).json({ status: 'SESSION_CREATED', orderId, h0 });
    } catch (err) {
        res.status(400).json({ error: 'Failed to create session', details: err.response?.data || err.message });
    }
});

app.post('/webhook/vendure-payment-settled', async (req, res) => {
    const { orderId, transactionId } = req.body;
    const h0 = sessionMap.get(orderId);
    if (!h0) return res.status(404).json({ error: 'Session not found' });
    try {
        await axios.post(
            \/v1/signal,
            { h0, signal_type: 'provider_ack', signal_ref: transactionId },
            { headers: { 'x-api-key': API_KEY } }
        );
        res.status(200).json({ status: 'SIGNAL_RECORDED' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to signal PayLock' });
    }
});

app.listen(3001, () => console.log('Server running on port 3001'));
