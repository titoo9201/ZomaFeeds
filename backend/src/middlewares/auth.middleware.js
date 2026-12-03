const foodPartnerModel = require("../models/foodpartner.model")
const userModel = require("../models/user.model")
const riderModel = require("../models/rider.model")
const { readRoleSession, readAllSessions } = require("../utils/authCookie");


async function authFoodPartnerMiddleware(req, res, next) {

    const decoded = readRoleSession(req.cookies, 'foodPartner');

    if (!decoded) {
        return res.status(401).json({
            message: "Please login first"
        })
    }

    try {

        const foodPartner = await foodPartnerModel.findById(decoded.id);

        if (!foodPartner) return res.status(401).json({ message: 'Food partner account not found' })

        req.foodPartner = foodPartner

        next()

    } catch (err) {

        return res.status(401).json({
            message: "Invalid token"
        })

    }

}

async function authUserMiddleware(req, res, next) {

    const decoded = readRoleSession(req.cookies, 'user');

    if (!decoded) {
        return res.status(401).json({
            message: "Please login first"
        })
    }

    try {

        const user = await userModel.findById(decoded.id);

        if (!user) return res.status(401).json({ message: 'User account not found' })

        req.user = user

        next()

    } catch (err) {

        return res.status(401).json({
            message: "Invalid token"
        })

    }

}

async function authRiderMiddleware(req, res, next) {

    const decoded = readRoleSession(req.cookies, 'rider');

    if (!decoded) {
        return res.status(401).json({
            message: "Please login first"
        })
    }

    try {

        const rider = await riderModel.findById(decoded.id);

        if (!rider) return res.status(401).json({ message: 'Rider account not found' })

        req.rider = rider

        next()

    } catch (err) {

        return res.status(401).json({
            message: "Invalid token"
        })

    }

}

async function authAnyMiddleware(req, res, next) {
    // A browser may be logged in as several roles at once (one cookie each) — attach them all;
    // each route checks the identity it cares about.
    const sessions = readAllSessions(req.cookies);
    if (!sessions.length) return res.status(401).json({ message: "Please login first" });
    try {
        for (const session of sessions) {
            if (session.role === 'user') req.user = await userModel.findById(session.id);
            else if (session.role === 'foodPartner') req.foodPartner = await foodPartnerModel.findById(session.id);
            else if (session.role === 'rider') req.rider = await riderModel.findById(session.id);
        }
        if (!req.user && !req.foodPartner && !req.rider) return res.status(401).json({ message: "Account not found" });
        next()
    } catch (err) {
        return res.status(401).json({ message: "Invalid token" })
    }
}

module.exports = {
    authFoodPartnerMiddleware,
    authUserMiddleware,
    authRiderMiddleware,
    authAnyMiddleware
}