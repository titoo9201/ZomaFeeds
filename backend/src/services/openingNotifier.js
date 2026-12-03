const notifyRequestModel = require('../models/notifyRequest.model');
const notificationModel = require('../models/notification.model');
const foodPartnerModel = require('../models/foodpartner.model');
const { isOpenNow } = require('../utils/openingHours');

const CHECK_INTERVAL_MS = 60 * 1000;

// "Notify me when open" requests are also fulfilled when a restaurant opens on its own schedule
// (its opening time arrives), not only when the partner flips the switch on the dashboard.
async function fulfilOpenedRestaurants() {
    const pending = await notifyRequestModel.find({ fulfilled: false }).select('user foodPartner').lean();
    if (!pending.length) return;

    const partnerIds = [...new Set(pending.map(request => String(request.foodPartner)))];
    const partners = await foodPartnerModel.find({ _id: { $in: partnerIds } }).select('name isOpen openingTime closingTime').lean();
    const openPartners = new Map(partners.filter(partner => isOpenNow(partner)).map(partner => [String(partner._id), partner]));
    if (!openPartners.size) return;

    const ready = pending.filter(request => openPartners.has(String(request.foodPartner)));
    await notificationModel.insertMany(ready.map(request => ({ user: request.user, message: `${openPartners.get(String(request.foodPartner)).name} is now open! Place your order.` })));
    await notifyRequestModel.updateMany({ _id: { $in: ready.map(request => request._id) } }, { fulfilled: true });
}

function startOpeningNotifier() {
    const run = () => fulfilOpenedRestaurants().catch(error => console.error('[openingNotifier] failed:', error.message));
    setInterval(run, CHECK_INTERVAL_MS);
}

module.exports = { startOpeningNotifier, fulfilOpenedRestaurants };
