const orderModel = require('../models/order.model');
const { publishOrder } = require('./orderEvents');

const CHECK_INTERVAL_MS = 30 * 1000;
const AUTO_CANCEL_MINUTES = Number(process.env.ORDER_AUTO_CANCEL_MINUTES) || 10;
const AUTO_CANCEL_REASON = "The restaurant didn't respond in time";

// A placed order (payment method chosen) that the restaurant hasn't accepted or rejected within
// AUTO_CANCEL_MINUTES is cancelled automatically, and refunded if it was prepaid.
async function cancelStaleOrders() {
    const cutoff = new Date(Date.now() - AUTO_CANCEL_MINUTES * 60 * 1000);
    const stale = await orderModel.find({ status: 'pending', paymentMethod: { $exists: true }, createdAt: { $lte: cutoff } }).select('_id paymentStatus');
    for (const order of stale) {
        const updated = await orderModel.findOneAndUpdate(
            { _id: order._id, status: 'pending' },
            { status: 'cancelled', cancellationReason: AUTO_CANCEL_REASON, ...(order.paymentStatus === 'paid' ? { paymentStatus: 'refunded' } : {}) },
            { new: true }
        ).populate([
            { path: 'items.food', select: 'name video description price foodPartner', populate: { path: 'foodPartner', select: 'name isOpen openingTime closingTime address phone profilePicture' } },
            { path: 'rider', select: 'name phone vehicleNumber profilePicture currentLocation' }
        ]);
        if (updated) await publishOrder(updated);
    }
}

function startOrderAutoCancel() {
    const run = () => cancelStaleOrders().catch(error => console.error('[orderAutoCancel] failed:', error.message));
    setInterval(run, CHECK_INTERVAL_MS);
}

module.exports = { startOrderAutoCancel, cancelStaleOrders, AUTO_CANCEL_MINUTES };
