const axios = require('axios');

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

// Email markup follows the Stitch E-01…E-05 designs (light only): neutral #F5F5F6 canvas, a 480px
// white card with a 16px radius, near-black "ZomaFeeds" header over a thin red rule, 21px heading,
// soft #F5F5F6 boxes for the OTP / bill / address, and a shared two-line footer. Table layout +
// inline CSS only (no flex, gradients, shadows or web fonts) so it renders in Gmail and Outlook.
const PRIMARY = '#D7141A';
const TEXT_MAIN = '#0F0F10';
const TEXT_MUTED = '#65656B';
const SURFACE_MUTED = '#F5F5F6';
const BORDER = '#E9E9EC';
const FONT = "'Segoe UI',Helvetica,Arial,sans-serif";

const escapeHtml = value => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function renderShell({ title = 'ZomaFeeds', preheader = '', heading, bodyHtml }) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ZomaFeeds — ${title}</title>
</head>
<body style="margin:0;padding:0;background-color:${SURFACE_MUTED};font-family:${FONT};color:${TEXT_MAIN};-webkit-text-size-adjust:100%;">
    <div style="display:none;font-size:1px;color:${SURFACE_MUTED};line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">${preheader}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${SURFACE_MUTED}" style="background-color:${SURFACE_MUTED};width:100%;border-collapse:collapse;">
        <tr>
            <td align="center" style="padding:24px 12px;">
                <!--[if mso]><table role="presentation" width="480" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#FFFFFF" style="max-width:480px;width:100%;background-color:#FFFFFF;border-radius:16px;border:1px solid ${BORDER};overflow:hidden;border-collapse:separate;">
                    <tr>
                        <td align="center" bgcolor="${TEXT_MAIN}" style="background-color:${TEXT_MAIN};padding:20px 24px;">
                            <span style="font-family:${FONT};font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;">ZomaFeeds</span>
                        </td>
                    </tr>
                    <tr>
                        <td bgcolor="${PRIMARY}" style="background-color:${PRIMARY};height:3px;line-height:3px;font-size:3px;">&nbsp;</td>
                    </tr>
                    <tr>
                        <td style="padding:28px 24px 24px 24px;">
                            ${heading ? `<h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:21px;line-height:1.3;font-weight:700;color:${TEXT_MAIN};">${heading}</h1>` : ''}
                            ${bodyHtml}
                        </td>
                    </tr>
                    <tr>
                        <td bgcolor="#FFFFFF" style="padding:18px 24px 24px 24px;border-top:1px solid ${BORDER};background-color:#FFFFFF;">
                            <p style="margin:0 0 8px 0;font-family:${FONT};font-size:13px;line-height:1.5;font-weight:600;color:${TEXT_MAIN};">Food discovery, one reel at a time. Watch it, crave it, order it.</p>
                            <p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.5;color:${TEXT_MUTED};">This is an automated message from ZomaFeeds — please don't reply to this email.</p>
                        </td>
                    </tr>
                </table>
                <!--[if mso]></td></tr></table><![endif]-->
            </td>
        </tr>
    </table>
</body>
</html>`;
}

const paragraph = (text, marginBottom = 16) => `<p style="margin:0 0 ${marginBottom}px 0;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT_MAIN};">${text}</p>`;
const note = (text, marginTop = 16) => `<p style="margin:${marginTop}px 0 0 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${TEXT_MUTED};">${text}</p>`;

// Light grey rounded box used for the OTP, the bill and highlighted lines.
const softBox = (innerHtml, padding = '14px 16px', align = '') => `
                            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${SURFACE_MUTED}" style="background-color:${SURFACE_MUTED};border:1px solid ${BORDER};border-radius:12px;border-collapse:separate;">
                                <tr>
                                    <td${align ? ` align="${align}"` : ''} style="padding:${padding};font-family:${FONT};">${innerHtml}</td>
                                </tr>
                            </table>`;

const formatMoney = value => {
    const amount = Number(value) || 0;
    return `${amount < 0 ? '-' : ''}₹${Math.abs(amount).toFixed(2)}`;
};

const capitalize = value => {
    const text = String(value || '');
    return text ? text[0].toUpperCase() + text.slice(1) : '';
};

const shortOrderId = order => String(order._id).slice(-6);
const restaurantOf = (order, fallback) => order.items?.[0]?.food?.foodPartner?.name || fallback;
const foodNamesOf = order => (order.items || []).map(item => item.food?.name).filter(Boolean).join(', ') || 'Your food';

async function sendMail({ to, subject, html }) {
    if (!process.env.BREVO_API_KEY || !process.env.MAIL_USER) {
        console.warn(`[mail] BREVO_API_KEY/MAIL_USER not set — skipping email to ${to}: "${subject}"`);
        return;
    }
    await axios.post(BREVO_API_URL, {
        sender: { name: 'ZomaFeeds', email: process.env.MAIL_USER },
        to: [{ email: to }],
        subject,
        htmlContent: html
    }, {
        headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            'api-key': process.env.BREVO_API_KEY
        },
        timeout: 15000
    });
}

// E-01 — OTP verification
async function sendOtpEmail(email, otp, purpose) {
    const action = purpose === 'login' ? 'log in to' : 'create';
    const bodyHtml = `
                            ${paragraph(`Use the code below to ${action} your ZomaFeeds account. It expires in 5 minutes.`, 22)}
                            ${softBox(`<span style="font-family:${FONT};font-size:32px;line-height:1.2;font-weight:700;letter-spacing:10px;color:${PRIMARY};padding-left:10px;">${escapeHtml(otp)}</span>`, '20px 16px', 'center')}
                            <p style="margin:22px 0 0 0;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT_MUTED};">If you didn't request this, you can safely ignore this email.</p>`;
    await sendMail({
        to: email,
        subject: `${otp} is your ZomaFeeds verification code`,
        html: renderShell({ title: "Verify it's you", preheader: `Your ZomaFeeds verification code is ${escapeHtml(otp)}. It expires in 5 minutes.`, heading: "Verify it's you", bodyHtml })
    });
}

// E-02 — Welcome / onboarding
async function sendWelcomeEmail(email, name) {
    const firstName = name?.trim()?.split(' ')[0] || 'there';
    const bodyHtml = `
                            ${paragraph(`Hi ${escapeHtml(name || 'there')},`, 14)}
                            ${paragraph('Your ZomaFeeds account is ready. Scroll bite-sized food reels, discover restaurants near you, and order in a tap.', 18)}
                            ${softBox(`<p style="margin:0;font-family:${FONT};font-size:15px;line-height:1.6;font-weight:600;color:${TEXT_MAIN};">We're glad you're here — happy eating!</p>`)}`;
    await sendMail({
        to: email,
        subject: 'Your ZomaFeeds account was created successfully',
        html: renderShell({ title: 'Welcome', preheader: 'Your ZomaFeeds account is ready. Scroll food reels and order in a tap.', heading: `Welcome, ${escapeHtml(firstName)}!`, bodyHtml })
    });
}

// Bill card shared by E-03 (order confirmed) and E-05 (delivered).
function billTable(order) {
    const b = order.billBreakdown || {};
    const itemsTotal = b.itemsTotal ?? order.total;
    const cell = (style, content, right = false) => `<td${right ? ' align="right"' : ''} style="font-family:${FONT};${style}">${content}</td>`;
    const itemRows = (order.items || []).map(item => {
        const price = Number(item.food?.price);
        const lineTotal = Number.isFinite(price) ? formatMoney(price * (item.quantity || 1)) : '';
        return `<tr>
                                                ${cell(`padding:0 0 10px 0;font-size:15px;line-height:1.5;font-weight:700;color:${TEXT_MAIN};`, `${escapeHtml(item.food?.name || 'Item')} × ${item.quantity}`)}
                                                ${cell(`padding:0 0 10px 8px;font-size:15px;line-height:1.5;font-weight:700;color:${TEXT_MAIN};white-space:nowrap;`, lineTotal, true)}
                                            </tr>`;
    }).join('') || `<tr>${cell(`padding:0 0 10px 0;font-size:15px;line-height:1.5;font-weight:700;color:${TEXT_MAIN};`, 'Food item')}${cell('padding:0 0 10px 8px;', '', true)}</tr>`;
    const divider = `<tr><td colspan="2" style="border-top:1px solid ${BORDER};height:1px;line-height:1px;font-size:1px;">&nbsp;</td></tr>`;
    const row = (label, value, { strong = false, top = 4, bottom = 4 } = {}) => `<tr>
                                                ${cell(`padding:${top}px 0 ${bottom}px 0;font-size:14px;line-height:1.5;color:${TEXT_MUTED};`, label)}
                                                ${cell(`padding:${top}px 0 ${bottom}px 8px;font-size:14px;line-height:1.5;${strong ? 'font-weight:600;' : ''}color:${TEXT_MAIN};white-space:nowrap;`, value, true)}
                                            </tr>`;
    const fees = [
        ['Item total', formatMoney(itemsTotal)],
        b.restaurantGST != null ? ['Restaurant GST', formatMoney(b.restaurantGST)] : null,
        b.packagingCharge > 0 ? ['Packaging charge', formatMoney(b.packagingCharge)] : null,
        ['Delivery fee', formatMoney(order.deliveryFee || 0)],
        b.platformFee != null ? ['Platform fee', formatMoney(b.platformFee)] : null,
        b.serviceGST != null ? ['GST on fees', formatMoney(b.serviceGST)] : null,
        b.roundOff ? ['Round off (COD only)', `${b.roundOff > 0 ? '+' : ''}${formatMoney(b.roundOff)}`] : null
    ].filter(Boolean);
    const feeRows = fees.map(([label, value], index) => row(label, value, { top: index === 0 ? 10 : 4, bottom: index === fees.length - 1 ? 10 : 4 })).join('');
    return softBox(`
                                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                                            ${itemRows}
                                            ${divider}
                                            ${feeRows}
                                            ${row('Payment method', escapeHtml((order.paymentMethod || '').toUpperCase()), { strong: true })}
                                            ${row('Payment status', escapeHtml(capitalize(order.paymentStatus)), { strong: true, bottom: 12 })}
                                            ${divider}
                                            <tr>
                                                ${cell(`padding:12px 0 0 0;font-size:16px;line-height:1.4;font-weight:700;color:${PRIMARY};`, 'Grand Total')}
                                                ${cell(`padding:12px 0 0 8px;font-size:16px;line-height:1.4;font-weight:700;color:${PRIMARY};white-space:nowrap;`, formatMoney(order.total), true)}
                                            </tr>
                                        </table>`, '16px 16px');
}

const deliveringToLine = address => `<strong>Delivering to:</strong> ${escapeHtml(address)}`;

// E-03 — Order confirmed (bill)
async function sendOrderBillEmail(email, order) {
    const restaurantName = restaurantOf(order, 'The restaurant');
    const bodyHtml = `
                            ${paragraph(`Great news — ${escapeHtml(restaurantName)} has accepted your order and started preparing it.`, 20)}
                            ${billTable(order)}
                            <p style="margin:18px 0 12px 0;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT_MAIN};">${deliveringToLine(order.address)}</p>
                            ${note('This is a dummy checkout for testing — no real payment was charged.', 0)}`;
    await sendMail({
        to: email,
        subject: `Order confirmed — your ZomaFeeds bill (#${String(order._id).slice(-6)})`,
        html: renderShell({ title: 'Order confirmed', preheader: `${escapeHtml(restaurantName)} has accepted your order #${shortOrderId(order)} and started preparing it.`, heading: 'Your order is confirmed!', bodyHtml })
    });
}

// E-04 — Out for delivery
async function sendOrderOutForDeliveryEmail(email, order) {
    const foodName = foodNamesOf(order);
    const restaurantName = restaurantOf(order, 'the restaurant');
    const bodyHtml = `
                            ${paragraph(`${escapeHtml(foodName)} from ${escapeHtml(restaurantName)} has left the kitchen and is on its way to you.`, 18)}
                            ${softBox(`<p style="margin:0;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT_MAIN};">${deliveringToLine(order.address)}</p>`)}
                            ${note('This is a dummy checkout for testing — no real delivery is dispatched.', 18)}`;
    await sendMail({
        to: email,
        subject: 'Your order is out for delivery — ZomaFeeds',
        html: renderShell({ title: 'Out for delivery', preheader: `${escapeHtml(foodName)} from ${escapeHtml(restaurantName)} is on its way to you.`, heading: 'Out for delivery', bodyHtml })
    });
}

// E-05 — Order delivered (receipt)
async function sendOrderDeliveredEmail(email, order) {
    const foodName = foodNamesOf(order);
    const restaurantName = restaurantOf(order, 'the restaurant');
    const bodyHtml = `
                            ${paragraph('Your order has been delivered successfully!', 12)}
                            ${paragraph(`We hope you enjoy ${escapeHtml(foodName)}. If you liked it, don't forget to rate the restaurant and your delivery partner on the app.`, 20)}
                            ${billTable(order)}
                            ${note('This is a dummy checkout for testing — no real delivery took place.', 18)}`;
    await sendMail({
        to: email,
        subject: 'Delivered! Enjoy your ZomaFeeds order 🎉',
        html: renderShell({ title: 'Order delivered', preheader: `Your order from ${escapeHtml(restaurantName)} has been delivered successfully!`, heading: 'Order delivered', bodyHtml })
    });
}

module.exports = { sendOtpEmail, sendWelcomeEmail, sendOrderBillEmail, sendOrderOutForDeliveryEmail, sendOrderDeliveredEmail };
