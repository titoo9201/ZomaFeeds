const { ROLES, readRoleSession, parseCookieHeader } = require('./utils/authCookie');
const riderModel = require('./models/rider.model');
const orderModel = require('./models/order.model');
const foodModel = require('./models/food.model');

let ioInstance = null;
const riderSockets = new Map();

function initSocket(server) {
    const { Server } = require('socket.io');
    ioInstance = new Server(server, {
        cors: {
            origin: process.env.FRONTEND_URL || 'http://localhost:5173',
            credentials: true
        }
    });

    ioInstance.on('connection', async socket => {
        console.log('Socket connection successfully connected:', socket.id);

        // A browser can be logged in as several roles (one cookie each); each tab tells us its role.
        const cookies = parseCookieHeader(socket.handshake.headers.cookie);
        const askedRole = socket.handshake.auth?.role;
        const decoded = (ROLES.includes(askedRole) ? [askedRole] : ROLES).map(role => readRoleSession(cookies, role)).find(Boolean) || null;

        // Personal room per logged-in account: order changes for this customer / restaurant / rider
        // arrive here on every page (see services/orderEvents.js).
        const roomPrefix = { user: 'user', foodPartner: 'partner', rider: 'rider' }[decoded?.role];
        if (roomPrefix) socket.join(`${roomPrefix}_${decoded.id}`);
        if (decoded?.role === 'user') socket.join('customers');
        socket.data.role = decoded?.role;
        socket.data.accountId = decoded?.id ? String(decoded.id) : '';

        if (decoded?.role === 'rider') {
            riderSockets.set(String(decoded.id), socket.id);
            socket.data.riderId = String(decoded.id);
            // Only online riders should receive new-order broadcasts.
            const rider = await riderModel.findById(decoded.id).select('isOnline').catch(() => null);
            if (rider?.isOnline) socket.join('riders_lobby');
        }

        // Only the order's own customer, rider or restaurant may follow it live (payloads carry
        // phone numbers and addresses).
        socket.on('join_order', async orderId => {
            if (!orderId || !socket.data.accountId) return;
            try {
                const order = await orderModel.findById(orderId).select('user rider items.food').lean();
                if (!order) return;
                const me = socket.data.accountId;
                let allowed = (socket.data.role === 'user' && String(order.user) === me) || (socket.data.role === 'rider' && String(order.rider || '') === me);
                if (!allowed && socket.data.role === 'foodPartner') {
                    const food = await foodModel.findById(order.items?.[0]?.food).select('foodPartner').lean();
                    allowed = String(food?.foodPartner || '') === me;
                }
                if (allowed) socket.join(`order_${orderId}`);
            } catch { /* invalid id — ignore */ }
        });

        socket.on('leave_order', orderId => {
            if (orderId) socket.leave(`order_${orderId}`);
        });

        socket.on('rider:location', ({ orderId, lat, lng } = {}) => {
            if (socket.data.role !== 'rider' || !orderId || lat == null || lng == null) return;
            ioInstance.to(`order_${orderId}`).emit('rider:location', { lat, lng, updatedAt: new Date() });
        });

        socket.on('disconnect', () => {
            if (socket.data.riderId && riderSockets.get(socket.data.riderId) === socket.id) {
                riderSockets.delete(socket.data.riderId);
            }
        });
    });
}

function getIO() {
    return ioInstance;
}

function getRiderSocketId(riderId) {
    return riderSockets.get(String(riderId));
}

function setRiderOnline(riderId, isOnline) {
    if (!ioInstance) return;
    const socketId = riderSockets.get(String(riderId));
    if (!socketId) return;
    const socket = ioInstance.sockets.sockets.get(socketId);
    if (!socket) return;
    if (isOnline) socket.join('riders_lobby');
    else socket.leave('riders_lobby');
}

module.exports = { initSocket, getIO, getRiderSocketId, setRiderOnline };
