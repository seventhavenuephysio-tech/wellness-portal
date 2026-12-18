const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const MONGO_URI = process.env.MONGO_URI;

if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => console.log('Connected to MongoDB Atlas'))
        .catch(err => console.error('MongoDB connection error:', err));
} else {
    console.warn('WARNING: MONGO_URI is missing from environment variables.');
}

const VALID_PAYMENT_MODES = [
    'Cash',
    'CIMAS USD',
    'CIMAS ZWG',
    'ALLIANCE USD',
    'FLIMAS USD',
    'FLIMAS ZWG',
    'CELLMED USD',
    'CELLMED ZWG',
    'FIRST MUTUAL USD',
    'FIRST MUTUAL ZWG',
    'FBC',
    'GENERATION HEALTH'
];

const BookingSchema = new mongoose.Schema({
    practitioner: { type: String, required: true },
    slot: { type: String, required: true },
    name: { type: String, required: true },
    phone: { type: String, default: '' },
    date: { type: String, required: true },
    visitType: { type: String, default: '' },
    notes: { type: String, default: '' },
    paymentMode: { type: String, enum: VALID_PAYMENT_MODES, default: 'Cash' }
});

const BlockSchema = new mongoose.Schema({
    practitioner: { type: String, required: true },
    slot: { type: String, required: true },
    date: { type: String, required: true },
    reason: { type: String, default: 'Away' }
});

const Booking = mongoose.model('Booking', BookingSchema);
const Block = mongoose.model('Block', BlockSchema);

const frontendPath = fs.existsSync(path.join(__dirname, '../frontend'))
    ? path.join(__dirname, '../frontend')
    : path.join(__dirname, 'frontend');

app.use(express.static(frontendPath));

app.get('/api/schedule', async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.json({ bookings: [], blocks: [] });
        }
        const rawBookings = await Booking.find({});
        const rawBlocks = await Block.find({});

        const bookings = rawBookings
            .filter(b => b && b.practitioner && b.slot && b.date)
            .map(b => {
                const obj = b.toObject();
                if (!VALID_PAYMENT_MODES.includes(obj.paymentMode)) {
                    obj.paymentMode = 'Cash';
                }
                return obj;
            });
        const blocks = rawBlocks.filter(b => b && b.practitioner && b.slot && b.date);

        res.json({ bookings, blocks });
    } catch (err) {
        console.error('Error fetching schedule:', err);
        res.status(500).json({ error: 'Failed to fetch schedule' });
    }
});

app.post('/api/bookings', async (req, res) => {
    const {
        practitioner,
        slot,
        name,
        phone,
        date,
        visitType = '',
        notes = '',
        paymentMode = 'Cash'
    } = req.body;

    if (!practitioner || !slot || !name || !date) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    const cleanMode = VALID_PAYMENT_MODES.includes(paymentMode) ? paymentMode : 'Cash';

    try {
        const booking = await Booking.create({
            practitioner: String(practitioner).trim(),
            slot: String(slot).trim(),
            name: String(name).trim(),
            phone: String(phone || '').trim(),
            date: String(date).trim(),
            visitType: String(visitType || '').trim(),
            notes: String(notes || '').trim(),
            paymentMode: cleanMode
        });
        res.status(201).json(booking);
    } catch (err) {
        console.error('Error saving booking:', err);
        res.status(500).json({ error: 'Failed to save booking' });
    }
});

app.delete('/api/bookings', async (req, res) => {
    const { practitioner, slot, date } = req.body;
    try {
        await Booking.deleteOne({
            practitioner: new RegExp(`^${practitioner}$`, 'i'),
            slot,
            date
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to cancel booking' });
    }
});

app.post('/api/block', async (req, res) => {
    const { practitioner, slot, date, reason } = req.body;
    if (!practitioner || !slot || !date) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const block = await Block.create({ practitioner, slot, date, reason });
        res.status(201).json(block);
    } catch (err) {
        res.status(500).json({ error: 'Failed to block slot' });
    }
});

app.delete('/api/block', async (req, res) => {
    const { practitioner, slot, date } = req.body;
    try {
        await Block.deleteOne({
            practitioner: new RegExp(`^${practitioner}$`, 'i'),
            slot,
            date
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to unblock slot' });
    }
});

app.get('*', (req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
