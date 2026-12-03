const orderModel = require('../models/order.model');
const foodModel = require('../models/food.model');
const foodPartnerModel = require('../models/foodpartner.model');
const notificationModel = require('../models/notification.model');
const mailService = require('../services/mail.service');
const mapService = require('../services/map.service');
const pricingService = require('../services/pricing.service');
const riderModel = require('../models/rider.model');
const { DEFAULT_DELIVERY_FEE, RIDER_PICKUP_RADIUS_KM } = require('../config/pricingConfig');
const { getIO, getRiderSocketId } = require('../socket');
const { publishOrder } = require('../services/orderEvents');
const { notifyPartnerOfFood } = require('../services/liveEvents');
const { isOpenNow } = require('../utils/openingHours');
const { estimateEta } = require('../utils/eta');
const { AUTO_CANCEL_MINUTES } = require('../services/orderAutoCancel');

// Adds the rider's average rating (from rated deliveries) and, for pending orders, the time the
// order will be auto-cancelled if the restaurant doesn't respond.
async function decorateOrder(order) {
    if (!order) return order;
    const object = order.toObject ? order.toObject() : order;
    if (object.rider?._id) {
        const [stats] = await orderModel.aggregate([{ $match: { rider: object.rider._id, riderRating: { $gte: 1 } } }, { $group: { _id: null, avg: { $avg: '$riderRating' }, count: { $sum: 1 } } }]);
        object.rider = { ...object.rider, averageRating: stats ? Number(stats.avg.toFixed(1)) : 0, ratingCount: stats?.count || 0 };
    }
    if (object.status === 'pending' && object.paymentMethod && object.createdAt) object.autoCancelAt = new Date(new Date(object.createdAt).getTime() + AUTO_CANCEL_MINUTES * 60 * 1000);
    return object;
}

const FOOD_POPULATE = { path: 'items.food', select: 'name video mediaType description price foodPartner', populate: { path: 'foodPartner', select: 'name isOpen openingTime closingTime address phone profilePicture cuisines prepTimeMinutes' } };
const RIDER_POPULATE = { path: 'rider', select: 'name phone vehicleNumber profilePicture currentLocation' };

// Every item in a cart must belong to the same restaurant — enforced client-side (switching
// restaurants clears the cart), but request bodies aren't trusted, so re-validate here. Returns
// the resolved food docs (current price/availability) plus the shared foodPartner.
async function resolveCartItems(itemsInput) {
    if (!Array.isArray(itemsInput) || itemsInput.length === 0) return { error: 'Your cart is empty' };
    const foods = await foodModel.find({ _id: { $in: itemsInput.map(item => item.food) } });
    const foodMap = new Map(foods.map(item => [String(item._id), item]));

    const resolved = [];
    for (const { food, quantity } of itemsInput) {
        const foodItem = foodMap.get(String(food));
        if (!foodItem) return { error: 'One of the items in your cart is no longer available' };
        const qty = Number(quantity);
        if (!Number.isInteger(qty) || qty < 1) return { error: 'A valid quantity is required for every item' };
        resolved.push({ foodItem, quantity: qty });
    }

    const partnerIds = new Set(resolved.map(item => String(item.foodItem.foodPartner)));
    if (partnerIds.size > 1) return { error: 'All items in an order must be from the same restaurant' };

    const foodPartner = await foodPartnerModel.findById(resolved[0].foodItem.foodPartner).select('isOpen openingTime closingTime address location packagingCharge prepTimeMinutes');
    if (!foodPartner) return { error: 'Restaurant not found' };

    return { resolved, foodPartner };
}

// Both ends are always already-confirmed coordinates now — the restaurant's stored location
// (set via PinConfirmMap at registration/profile-update) and the customer's chosen saved
// address (also pin-confirmed). No text address to geocode anywhere in this path anymore.
async function calculateDeliveryQuote({ foodPartner, dropLat, dropLng }) {
    const pickupLocation = foodPartner.location?.coordinates?.length === 2
        ? { lat: foodPartner.location.coordinates[1], lng: foodPartner.location.coordinates[0] }
        : null;
    const dropLocation = { lat: Number(dropLat), lng: Number(dropLng) };

    let distanceKm = null;
    if (pickupLocation && dropLocation) {
        const route = await mapService.getRoute(pickupLocation, dropLocation);
        if (route) distanceKm = Number((route.distance / 1000).toFixed(2));
    }

    let deliveryFee = pricingService.calculateDeliveryFee(distanceKm);
    // Both points are known coordinates, so a null distance here means OSRM's routing
    // service itself failed (network hiccup) — not an address problem. Don't block the
    // order over that, charge a standard delivery fee instead.
    if (deliveryFee == null && distanceKm == null) deliveryFee = DEFAULT_DELIVERY_FEE;

    return { dropLocation, pickupLocation, distanceKm, deliveryFee };
}

// Riders only see orders whose restaurant is within RIDER_PICKUP_RADIUS_KM of their last known
// location. A rider whose location isn't known yet sees nothing until their first GPS fix.
function isWithinPickupRadius(riderLocation, pickupLocation) {
    return mapService.distanceMeters(riderLocation, pickupLocation) <= RIDER_PICKUP_RADIUS_KM * 1000;
}

async function notifyNearbyRiders(io, order) {
    const riders = await riderModel.find({ isOnline: true, 'currentLocation.lat': { $exists: true } }).select('currentLocation').lean();
    riders
        .filter(rider => isWithinPickupRadius(rider.currentLocation, order.pickupLocation))
        .forEach(rider => {
            const socketId = getRiderSocketId(rider._id);
            if (socketId) io.to(socketId).emit('order:new', order);
        });
}

function deliveryQuoteErrorMessage() {
    return "This address is outside the restaurant's delivery range.";
}

async function quoteOrder(req, res) {
    try {
        const { items, lat, lng, paymentMethod } = req.body;
        if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return res.status(400).json({ message: 'A delivery location is required — select a saved address with a confirmed pin' });

        const { error, resolved, foodPartner } = await resolveCartItems(items);
        if (error) return res.status(400).json({ message: error });
        if (!foodPartner.location) return res.status(409).json({ message: "This restaurant hasn't set up their location yet" });

        const { distanceKm, deliveryFee } = await calculateDeliveryQuote({ foodPartner, dropLat: lat, dropLng: lng });
        if (deliveryFee == null) return res.status(409).json({ message: deliveryQuoteErrorMessage() });

        const itemsTotal = resolved.reduce((sum, item) => sum + item.quantity * item.foodItem.price, 0);
        let bill = pricingService.computeBill(itemsTotal, deliveryFee, foodPartner.packagingCharge || 0);
        // COD is settled in cash — preview the whole-rupee amount the customer will actually
        // pay, not a decimal figure nobody can hand over exactly.
        if (paymentMethod === 'cod') bill = pricingService.applyCodRounding(bill);
        res.json({ bill: { ...bill, distanceKm, ...(estimateEta({ distanceKm, prepTimeMinutes: foodPartner.prepTimeMinutes }) || {}) } });
    } catch (error) {
        console.error('[quoteOrder] failed:', error);
        res.status(500).json({ message: error.message || 'Could not calculate the bill right now' });
    }
}

async function createOrder(req, res) {
    try {
        const { items, address, lat, lng } = req.body;
        if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return res.status(400).json({ message: 'A delivery location is required — select a saved address with a confirmed pin' });

        const { error, resolved, foodPartner } = await resolveCartItems(items);
        if (error) return res.status(400).json({ message: error });
        if (!isOpenNow(foodPartner)) return res.status(409).json({ message: 'This restaurant is currently closed', foodPartnerId: String(foodPartner._id) });
        const unavailableItem = resolved.find(item => !item.foodItem.isAvailable);
        if (unavailableItem) return res.status(409).json({ message: `${unavailableItem.foodItem.name} is currently unavailable` });
        if (!foodPartner.location) return res.status(409).json({ message: "This restaurant hasn't set up their location yet" });

        const { dropLocation, pickupLocation, distanceKm, deliveryFee } = await calculateDeliveryQuote({ foodPartner, dropLat: lat, dropLng: lng });
        if (deliveryFee == null) return res.status(409).json({ message: deliveryQuoteErrorMessage() });

        const itemsTotal = resolved.reduce((sum, item) => sum + item.quantity * item.foodItem.price, 0);
        const bill = pricingService.computeBill(itemsTotal, deliveryFee, foodPartner.packagingCharge || 0);

        const order = await orderModel.create({
            user: req.user._id,
            items: resolved.map(item => ({ food: item.foodItem._id, quantity: item.quantity })),
            address: address?.trim() || `Pinned location (${dropLocation.lat.toFixed(5)}, ${dropLocation.lng.toFixed(5)})`,
            total: bill.grandTotal, deliveryFee, distanceKm, dropLocation, pickupLocation,
            ...(estimateEta({ distanceKm, prepTimeMinutes: foodPartner.prepTimeMinutes }) || {}),
            billBreakdown: {
                itemsTotal: bill.itemsTotal, restaurantGST: bill.restaurantGST, packagingCharge: bill.packagingCharge,
                platformFee: bill.platformFee, serviceGST: bill.serviceGST
            }
        });
        await order.populate(FOOD_POPULATE);
        res.status(201).json({ order });
    } catch (error) {
        console.error('[createOrder] failed:', error);
        res.status(500).json({ message: error.message || 'Could not place this order' });
    }
}

async function getMyOrders(req, res) {
    const orders = await orderModel.find({ user: req.user._id }).populate([FOOD_POPULATE, RIDER_POPULATE]).sort({ createdAt: -1 });
    res.json({ orders: await Promise.all(orders.map(order => decorateOrder(order))) });
}

async function getOrder(req, res) {
    const order = await orderModel.findOne({ _id: req.params.id, user: req.user._id }).populate([FOOD_POPULATE, RIDER_POPULATE]);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json({ order: await decorateOrder(order) });
}

async function payOrder(req, res) {
    const { paymentMethod } = req.body;
    if (!['upi', 'card', 'cod'].includes(paymentMethod)) return res.status(400).json({ message: 'A valid payment method (upi, card, or cod) is required' });

    const order = await orderModel.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    order.paymentMethod = paymentMethod;
    order.paymentStatus = paymentMethod === 'cod' ? 'unpaid' : 'paid';
    // COD is settled in cash — round the stored total to a whole rupee (the amount the rider
    // will actually collect) and record the adjustment, so the itemised bill still reconciles.
    if (paymentMethod === 'cod') {
        const rounded = pricingService.applyCodRounding({
            itemsTotal: order.billBreakdown.itemsTotal, restaurantGST: order.billBreakdown.restaurantGST,
            packagingCharge: order.billBreakdown.packagingCharge, deliveryFee: order.deliveryFee,
            platformFee: order.billBreakdown.platformFee, serviceGST: order.billBreakdown.serviceGST,
            grandTotal: order.total
        });
        order.total = rounded.grandTotal;
        order.billBreakdown.roundOff = rounded.roundOff;
    }
    await order.save();
    await order.populate(FOOD_POPULATE);
    publishOrder(order);
    res.json({ order, message: paymentMethod === 'cod' ? 'Order placed for cash on delivery' : 'Dummy payment completed' });
}

const MAX_HISTORY_DAYS = 180;

async function getPartnerOrders(req, res) {
    const foodIds = (await foodModel.find({ foodPartner: req.foodPartner._id }).select('_id')).map(item => item._id);

    const requestedDays = Number(req.query.days) || 30;
    const rangeDays = Math.min(Math.max(requestedDays, 1), MAX_HISTORY_DAYS);

    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    const startOfYesterday = new Date(startOfToday); startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    const startOfLast30Days = new Date(startOfToday); startOfLast30Days.setDate(startOfLast30Days.getDate() - 30);
    const fetchFrom = new Date(startOfToday); fetchFrom.setDate(fetchFrom.getDate() - Math.max(rangeDays, 30));

    const orders = await orderModel.find({ 'items.food': { $in: foodIds }, paymentMethod: { $exists: true }, createdAt: { $gte: fetchFrom } })
        .populate('items.food', 'name video')
        .populate('user', 'fullName phone email')
        .populate('rider', 'name phone vehicleNumber')
        .sort({ createdAt: -1 });

    const isServed = order => ['preparing', 'out_for_delivery', 'delivered'].includes(order.status);
    const bucketStats = list => ({
        served: list.filter(isServed).length,
        revenue: list.filter(order => order.paymentStatus === 'paid').reduce((sum, order) => sum + (order.billBreakdown?.itemsTotal || order.total), 0)
    });

    const today = orders.filter(order => order.createdAt >= startOfToday);
    const yesterday = orders.filter(order => order.createdAt >= startOfYesterday && order.createdAt < startOfToday);
    const withinRange = orders.filter(order => order.createdAt >= new Date(startOfToday.getTime() - rangeDays * 86400000));
    const past = withinRange.filter(order => order.createdAt < startOfYesterday);
    const last30Days = orders.filter(order => order.createdAt >= startOfLast30Days);

    res.json({
        today,
        yesterday,
        past,
        stats: { today: bucketStats(today), yesterday: bucketStats(yesterday), last30Days: bucketStats(last30Days) },
        rangeDays,
        maxHistoryDays: MAX_HISTORY_DAYS
    });
}

async function respondToOrder(req, res) {
    const { decision, reason } = req.body;
    if (!['accept', 'reject'].includes(decision)) return res.status(400).json({ message: 'Decision must be accept or reject' });
    const foodIds = (await foodModel.find({ foodPartner: req.foodPartner._id }).select('_id')).map(item => item._id);
    const order = await orderModel.findOne({ _id: req.params.id, 'items.food': { $in: foodIds } });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.status !== 'pending') return res.status(400).json({ message: 'This order has already been responded to' });

    if (decision === 'accept') {
        order.status = 'preparing';
    } else {
        if (!reason?.trim()) return res.status(400).json({ message: 'A reason is required to reject an order' });
        order.status = 'cancelled';
        order.cancellationReason = reason.trim();
        if (order.paymentStatus === 'paid') order.paymentStatus = 'refunded';
    }
    await order.save();
    await order.populate([FOOD_POPULATE, { path: 'user', select: 'email fullName' }]);

    if (decision === 'accept') {
        mailService.sendOrderBillEmail(order.user.email, order).catch(error => console.error('[mail] order bill email failed:', error.message));
        const io = getIO();
        if (io) notifyNearbyRiders(io, order).catch(error => console.error('[respondToOrder] rider broadcast failed:', error.message));
    }
    publishOrder(order);

    res.json({ order });
}

const NEXT_STATUS = { preparing: 'out_for_delivery', out_for_delivery: 'delivered' };

async function advanceOrderStatus(req, res) {
    const foodIds = (await foodModel.find({ foodPartner: req.foodPartner._id }).select('_id')).map(item => item._id);
    const order = await orderModel.findOne({ _id: req.params.id, 'items.food': { $in: foodIds } });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.rider) return res.status(400).json({ message: 'This order is being handled by a delivery rider' });
    const next = NEXT_STATUS[order.status];
    if (!next) return res.status(400).json({ message: `Cannot advance an order from status "${order.status}"` });
    order.status = next;
    await order.save();
    await order.populate([FOOD_POPULATE, { path: 'user', select: 'email fullName' }]);

    if (next === 'out_for_delivery') {
        mailService.sendOrderOutForDeliveryEmail(order.user.email, order).catch(error => console.error('[mail] out-for-delivery email failed:', error.message));
    } else if (next === 'delivered') {
        mailService.sendOrderDeliveredEmail(order.user.email, order).catch(error => console.error('[mail] delivered email failed:', error.message));
    }
    publishOrder(order);
    if (next === 'delivered') getIO()?.to(`order_${order._id}`).emit('order:delivered', order);

    res.json({ order });
}

async function startDelivery(req, res) {
    try {
        const order = await orderModel.findOneAndUpdate(
            { _id: req.params.id, rider: req.rider._id, riderStatus: 'picked_up' },
            { riderStatus: 'out_for_delivery', status: 'out_for_delivery' },
            { new: true }
        );
        if (!order) return res.status(404).json({ message: 'Order not found or not picked up yet' });
        await order.populate([FOOD_POPULATE, { path: 'user', select: 'email fullName phone' }, RIDER_POPULATE]);

        mailService.sendOrderOutForDeliveryEmail(order.user.email, order).catch(error => console.error('[mail] out-for-delivery email failed:', error.message));

        publishOrder(order);

        res.json({ order });
    } catch (error) {
        console.error('[startDelivery] failed:', error);
        res.status(500).json({ message: error.message || 'Could not start this delivery' });
    }
}

async function getAvailableOrders(req, res) {
    try {
        const orders = await orderModel.find({ status: 'preparing', rider: null })
            .populate(FOOD_POPULATE)
            .sort({ createdAt: -1 });
        const nearbyOrders = orders.filter(order => isWithinPickupRadius(req.rider.currentLocation, order.pickupLocation));
        res.json({ orders: nearbyOrders, radiusKm: RIDER_PICKUP_RADIUS_KM, hasRiderLocation: Boolean(req.rider.currentLocation?.lat) });
    } catch (error) {
        console.error('[getAvailableOrders] failed:', error);
        res.status(500).json({ message: error.message || 'Could not load available orders' });
    }
}

async function getActiveRiderOrder(req, res) {
    try {
        const order = await orderModel.findOne({ rider: req.rider._id, riderStatus: { $in: ['assigned', 'picked_up', 'out_for_delivery'] } })
            .populate([FOOD_POPULATE, { path: 'user', select: 'fullName phone' }]);
        res.json({ order: order || null });
    } catch (error) {
        console.error('[getActiveRiderOrder] failed:', error);
        res.status(500).json({ message: error.message || 'Could not load your active delivery' });
    }
}

async function acceptDelivery(req, res) {
    try {
        const candidate = await orderModel.findOne({ _id: req.params.id, status: 'preparing', rider: null }).select('pickupLocation');
        if (!candidate) return res.status(409).json({ message: 'This order has already been claimed or is not available' });
        if (!isWithinPickupRadius(req.rider.currentLocation, candidate.pickupLocation)) return res.status(400).json({ message: `This restaurant is more than ${RIDER_PICKUP_RADIUS_KM} km from your current location` });

        const order = await orderModel.findOneAndUpdate(
            { _id: req.params.id, status: 'preparing', rider: null },
            { rider: req.rider._id, riderStatus: 'assigned' },
            { new: true }
        );
        if (!order) return res.status(409).json({ message: 'This order has already been claimed or is not available' });
        await order.populate([FOOD_POPULATE, { path: 'user', select: 'email fullName phone' }, RIDER_POPULATE]);

        const io = getIO();
        if (io) {
            io.to('riders_lobby').emit('order:assigned', { orderId: String(order._id) });
            const riderSocketId = getRiderSocketId(req.rider._id);
            if (riderSocketId) io.to(riderSocketId).emit('order:assigned', { orderId: String(order._id), order });
        }
        publishOrder(order);

        res.json({ order });
    } catch (error) {
        console.error('[acceptDelivery] failed:', error);
        res.status(500).json({ message: error.message || 'Could not accept this delivery' });
    }
}

async function pickupOrder(req, res) {
    try {
        const order = await orderModel.findOneAndUpdate(
            { _id: req.params.id, rider: req.rider._id, riderStatus: 'assigned' },
            { riderStatus: 'picked_up' },
            { new: true }
        );
        if (!order) return res.status(404).json({ message: 'Order not found or not assigned to you' });
        await order.populate([FOOD_POPULATE, { path: 'user', select: 'email fullName phone' }, RIDER_POPULATE]);

        const itemNames = (order.items || []).map(item => item.food?.name).filter(Boolean).join(', ') || 'your food';
        notificationModel.create({ user: order.user._id, message: `Your order for ${itemNames} has been picked up and will be on its way soon.` }).catch(error => console.error('[notification] pickup notification failed:', error.message));

        publishOrder(order);

        res.json({ order });
    } catch (error) {
        console.error('[pickupOrder] failed:', error);
        res.status(500).json({ message: error.message || 'Could not mark this order as picked up' });
    }
}

// The rider is the one who confirms a COD delivery now (Zomato/Swiggy pattern) — tapping
// "Cash Collected & Mark Delivered" both completes the delivery AND settles the payment in one
// action, instead of waiting on a separate customer-side confirmation step.
async function deliverOrder(req, res) {
    try {
        const order = await orderModel.findOne({ _id: req.params.id, rider: req.rider._id, riderStatus: 'out_for_delivery' });
        if (!order) return res.status(404).json({ message: 'Order not found or not out for delivery yet' });

        const distance = mapService.distanceMeters(req.rider.currentLocation, order.dropLocation);
        if (distance > mapService.ARRIVAL_THRESHOLD_METERS) return res.status(400).json({ message: "You need to be at the customer's location to complete delivery" });

        order.riderStatus = 'delivered';
        order.status = 'delivered';
        if (order.paymentMethod === 'cod') order.paymentStatus = 'paid';
        await order.save();

        const deliveredOrder = await orderModel.findById(order._id).populate([FOOD_POPULATE, { path: 'user', select: 'email fullName phone' }, RIDER_POPULATE]);

        mailService.sendOrderDeliveredEmail(deliveredOrder.user.email, deliveredOrder).catch(error => console.error('[mail] delivered email failed:', error.message));

        const io = getIO();
        if (io) {
            publishOrder(deliveredOrder);
            // Purpose-built event so the customer's tracking screen can specifically react
            // (transition off the live map, straight into the post-delivery rating screen)
            // rather than treating this the same as any other in-flight status change.
            io.to(`order_${order._id}`).emit('order:delivered', deliveredOrder);
        }

        res.json({ order: deliveredOrder });
    } catch (error) {
        console.error('[deliverOrder] failed:', error);
        res.status(500).json({ message: error.message || 'Could not mark this order as delivered' });
    }
}

// Basic post-delivery ratings for the restaurant and the rider (separate from the existing
// per-dish review). Both fields are optional and independently settable; kept simple — no
// aggregation into any stats yet, just recorded on the order itself.
async function rateOrder(req, res) {
    try {
        const { foodPartnerRating, riderRating, foodPartnerReviewText, riderReviewText } = req.body;
        const order = await orderModel.findOne({ _id: req.params.id, user: req.user._id });
        if (!order) return res.status(404).json({ message: 'Order not found' });
        if (order.status !== 'delivered') return res.status(400).json({ message: 'You can only rate an order once it has been delivered' });

        if (foodPartnerRating !== undefined) {
            const rating = Number(foodPartnerRating);
            if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: 'Restaurant rating must be a whole number from 1 to 5' });
            order.foodPartnerRating = rating;
        }
        if (riderRating !== undefined) {
            const rating = Number(riderRating);
            if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: 'Rider rating must be a whole number from 1 to 5' });
            order.riderRating = rating;
        }
        if (typeof foodPartnerReviewText === 'string') order.foodPartnerReviewText = foodPartnerReviewText.trim().slice(0, 500);
        if (typeof riderReviewText === 'string') order.riderReviewText = riderReviewText.trim().slice(0, 500);
        await order.save();
        notifyPartnerOfFood(order.items?.[0]?.food, 'rating');
        res.json({ order });
    } catch (error) {
        console.error('[rateOrder] failed:', error);
        res.status(500).json({ message: error.message || 'Could not save your rating' });
    }
}

// Restaurant → customer road route never changes for an order, so it is fetched from OSRM once.
const deliveryRouteCache = new Map();
const MAX_CACHED_ROUTES = 500;
async function getDeliveryRoute(order) {
    const key = String(order._id);
    if (deliveryRouteCache.has(key)) return deliveryRouteCache.get(key);
    const route = await mapService.getRoute(order.pickupLocation, order.dropLocation);
    if (route) {
        if (deliveryRouteCache.size >= MAX_CACHED_ROUTES) deliveryRouteCache.delete(deliveryRouteCache.keys().next().value);
        deliveryRouteCache.set(key, route);
    }
    return route;
}

// Tracking map data: `route` = rider → next stop (restaurant while heading to pickup, customer
// after pickup) with its live duration for the ETA; `deliveryRoute` = the whole restaurant →
// customer road, so the map always shows the full journey even when the rider is next to a stop.
async function getOrderRoute(req, res) {
    try {
        const order = await orderModel.findById(req.params.id).populate('rider', 'currentLocation');
        if (!order) return res.status(404).json({ message: 'Order not found' });

        const isOwner = (req.user && String(order.user) === String(req.user._id)) || (req.rider && order.rider && String(order.rider._id) === String(req.rider._id));
        if (!isOwner) return res.status(403).json({ message: 'Access denied' });

        const destination = order.riderStatus === 'assigned' ? order.pickupLocation : order.dropLocation;
        const riderLocation = order.rider?.currentLocation?.lat ? order.rider.currentLocation : null;
        const [route, deliveryRoute] = await Promise.all([
            riderLocation && destination?.lat ? mapService.getRoute(riderLocation, destination) : null,
            order.pickupLocation?.lat && order.dropLocation?.lat ? getDeliveryRoute(order) : null
        ]);
        if (!route && !deliveryRoute) return res.status(riderLocation ? 502 : 404).json({ message: riderLocation ? 'Could not calculate route right now' : 'Rider location not available yet' });

        res.json({ route, deliveryRoute, leg: order.riderStatus === 'assigned' ? 'to_pickup' : 'to_drop' });
    } catch (error) {
        console.error('[getOrderRoute] failed:', error);
        res.status(500).json({ message: error.message || 'Could not calculate route right now' });
    }
}

module.exports = {
    createOrder, quoteOrder, getMyOrders, getOrder, payOrder, getPartnerOrders, respondToOrder, advanceOrderStatus,
    getAvailableOrders, getActiveRiderOrder, acceptDelivery, pickupOrder, startDelivery, deliverOrder,
    rateOrder, getOrderRoute
};
