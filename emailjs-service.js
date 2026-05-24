/* =============================================================
   KasiTaylored Studio — emailjs-service.js
   
   HOW TO SET UP (one time only):
   1. Go to emailjs.com → sign up free
   2. Add Email Service → connect Gmail → copy Service ID
   3. Create Template with these variables:
        {{to_email}} {{name}} {{email}} {{subject}} {{message}} {{time}}
      Copy Template ID
   4. Account → General → copy Public Key
   5. Go to your live site → Profile → bottom nav
      → Notifications page → paste all 3 values → Save
   
   That's it. All emails work automatically after that.
   ============================================================= */

const EMAILJS_ADMIN = "kasitayloredstudio@gmail.com";
const EMAILJS_SERVICE_ID  = "service_sw80nek";
const EMAILJS_TEMPLATE_ID = "template_8oq4x5m";
const EMAILJS_PUBLIC_KEY  = "oqaQgBOIVN4IpQgt-";
const EMAILJS_STORAGE_KEY = "kts_emailjs_config";

/* Load config — hardcoded credentials take priority */
function _getEmailConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(EMAILJS_STORAGE_KEY)) || {};
    return {
      serviceId:  EMAILJS_SERVICE_ID,
      templateId: EMAILJS_TEMPLATE_ID,
      publicKey:  EMAILJS_PUBLIC_KEY,
      adminEmail: saved.adminEmail || EMAILJS_ADMIN
    };
  } catch(e) {
    return { serviceId: EMAILJS_SERVICE_ID, templateId: EMAILJS_TEMPLATE_ID, publicKey: EMAILJS_PUBLIC_KEY, adminEmail: EMAILJS_ADMIN };
  }
}

/* Save config to localStorage (only saves adminEmail now — credentials are hardcoded) */
function saveEmailConfig(serviceId, templateId, publicKey, adminEmail) {
  const cfg = { serviceId: EMAILJS_SERVICE_ID, templateId: EMAILJS_TEMPLATE_ID, publicKey: EMAILJS_PUBLIC_KEY, adminEmail: adminEmail || EMAILJS_ADMIN };
  localStorage.setItem(EMAILJS_STORAGE_KEY, JSON.stringify(cfg));
  _emailjsReady = false;
  _initEmailJS();
  return cfg;
}

let _emailjsReady = false;

function _initEmailJS() {
  if (_emailjsReady) return true;
  if (typeof emailjs === "undefined") { console.warn("[EmailJS] SDK not loaded."); return false; }
  try {
    emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    _emailjsReady = true;
    console.log("[EmailJS] ✔ Initialized");
    return true;
  } catch(e) { console.error("[EmailJS] Init failed:", e); return false; }
}

function _now() {
  return new Date().toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" });
}

async function _sendEmail({ toEmail, name, replyTo, subject, message }) {
  const cfg = _getEmailConfig();
  if (!cfg.publicKey || !cfg.serviceId || !cfg.templateId) {
    console.warn("[EmailJS] Not configured. Set credentials in Notifications page.");
    return;
  }
  if (!_initEmailJS()) return;
  try {
    await emailjs.send(cfg.serviceId, cfg.templateId, {
      to_email: toEmail,
      name:     name     || "KasiTaylored Studio",
      email:    replyTo  || cfg.adminEmail || EMAILJS_ADMIN,
      subject:  subject,
      time:     _now(),
      message:  message,
    });
    console.log("[EmailJS] ✔ Sent →", subject);
  } catch(err) {
    console.error("[EmailJS] Failed:", err?.text || err);
  }
}

/* ── Init on load ── */
document.addEventListener("DOMContentLoaded", function() {
  _initEmailJS();
});

/* =============================================================
   EMAIL TRIGGERS — called from script.js
   ============================================================= */

/* 1. Welcome email after signup */
async function emailWelcomeBuyer({ toName, toEmail }) {
  await _sendEmail({
    toEmail,
    name:    "KasiTaylored Studio",
    replyTo: EMAILJS_ADMIN,
    subject: "Welcome to KasiTaylored Studio! 🎉",
    message: `Hi ${toName},\n\nWelcome to KasiTaylored Studio — South Africa's marketplace for authentic township fashion.\n\nYour account is ready. Start exploring:\nhttps://nlkasitayloredstudio.netlify.app\n\n— The KasiTaylored Team`
  });
}

/* 2. Email verification code */
async function emailVerificationCode({ toName, toEmail, code }) {
  await _sendEmail({
    toEmail,
    name:    "KasiTaylored Studio",
    replyTo: EMAILJS_ADMIN,
    subject: `Your verification code: ${code}`,
    message: `Hi ${toName},\n\nYour KasiTaylored Studio verification code is:\n\n    ${code}\n\nThis code expires in 10 minutes.\n\nIf you did not request this, please ignore this email.\n\n— KasiTaylored Studio`
  });
}

/* 3. Order placed — admin alert + buyer confirmation */
async function emailOrderPlaced({ buyerName, buyerEmail, orderRef, orderTotal, orderItems, deliveryAddress }) {
  const cfg = _getEmailConfig();
  const adminEmail = cfg.adminEmail || EMAILJS_ADMIN;
  const items = Array.isArray(orderItems)
    ? orderItems.map(i => `  • ${i.name}${i.size ? ` (${i.size})` : ""} x${i.qty||1} — R${Number(i.price).toFixed(2)}`).join("\n")
    : String(orderItems);

  /* Admin alert */
  await _sendEmail({
    toEmail:  adminEmail,
    name:     buyerName,
    replyTo:  buyerEmail,
    subject:  `🛍️ New Order: ${orderRef} — R${Number(orderTotal).toFixed(2)}`,
    message:  `NEW ORDER RECEIVED\n\nRef:      ${orderRef}\nBuyer:    ${buyerName} (${buyerEmail})\nTotal:    R${Number(orderTotal).toFixed(2)}\nAddress:  ${deliveryAddress}\n\nItems:\n${items}`
  });

  /* Buyer confirmation */
  await _sendEmail({
    toEmail:  buyerEmail,
    name:     "KasiTaylored Studio",
    replyTo:  adminEmail,
    subject:  `✅ Order Confirmed — ${orderRef}`,
    message:  `Hi ${buyerName},\n\nYour order has been placed successfully!\n\nOrder Reference: ${orderRef}\nTotal: R${Number(orderTotal).toFixed(2)}\nDelivery to: ${deliveryAddress}\n\nItems ordered:\n${items}\n\nWe will notify you once your order is dispatched.\n\nThank you for shopping with KasiTaylored Studio!\n— The KasiTaylored Team`
  });
}

/* 4. Order status updated — notify buyer */
async function emailOrderStatusUpdate({ buyerName, buyerEmail, orderRef, newStatus }) {
  const statusMessages = {
    "Processing":       "Your order is being prepared by the seller.",
    "Shipped":          "Great news — your order has been shipped!",
    "Out for Delivery": "Your order is out for delivery today!",
    "Delivered":        "Your order has been delivered. We hope you love it!",
    "Cancelled":        "Your order has been cancelled. Contact us if you have questions."
  };
  const msg = statusMessages[newStatus] || `Your order status has been updated to: ${newStatus}`;
  await _sendEmail({
    toEmail:  buyerEmail,
    name:     "KasiTaylored Studio",
    replyTo:  EMAILJS_ADMIN,
    subject:  `Order Update — ${orderRef}: ${newStatus}`,
    message:  `Hi ${buyerName},\n\n${msg}\n\nOrder Reference: ${orderRef}\nNew Status: ${newStatus}\n\nTrack your order at:\nhttps://nlkasitayloredstudio.netlify.app/orders.html\n\n— KasiTaylored Studio`
  });
}

/* 5. New seller registered — admin alert */
async function emailNewSellerRegistered({ sellerName, sellerEmail }) {
  const cfg = _getEmailConfig();
  await _sendEmail({
    toEmail:  cfg.adminEmail || EMAILJS_ADMIN,
    name:     sellerName,
    replyTo:  sellerEmail,
    subject:  `🧵 New Seller Registration: ${sellerName}`,
    message:  `A new seller has registered on KasiTaylored Studio.\n\nName:  ${sellerName}\nEmail: ${sellerEmail}\n\nPlease review their profile and grant access as needed.\n\nView seller dashboard:\nhttps://nlkasitayloredstudio.netlify.app/analytics.html`
  });
}

/* 6. New product listed — admin alert */
async function emailNewProductListed({ sellerName, productName, productPrice, productCategory }) {
  const cfg = _getEmailConfig();
  await _sendEmail({
    toEmail:  cfg.adminEmail || EMAILJS_ADMIN,
    name:     sellerName,
    replyTo:  cfg.adminEmail || EMAILJS_ADMIN,
    subject:  `📦 New Listing: ${productName} by ${sellerName}`,
    message:  `A new product has been listed.\n\nSeller:   ${sellerName}\nProduct:  ${productName}\nPrice:    R${Number(productPrice).toFixed(2)}\nCategory: ${productCategory || "Uncategorised"}\n\nView on the platform:\nhttps://nlkasitayloredstudio.netlify.app/portfolio.html`
  });
}

/* 7. New review — admin alert */
async function emailNewReview({ reviewerName, reviewerEmail, productName, rating, reviewText }) {
  const cfg = _getEmailConfig();
  await _sendEmail({
    toEmail:  cfg.adminEmail || EMAILJS_ADMIN,
    name:     reviewerName,
    replyTo:  reviewerEmail,
    subject:  `⭐ New Review: ${productName} — ${rating}/5`,
    message:  `A new review has been submitted.\n\nProduct:  ${productName}\nRating:   ${"★".repeat(rating)}${"☆".repeat(5-rating)} (${rating}/5)\nReviewer: ${reviewerName}\n\n"${reviewText}"`
  });
}

/* 8. Contact form */
async function emailContactForm({ fromName, fromEmail, subject, message }) {
  const cfg = _getEmailConfig();
  await _sendEmail({
    toEmail:  cfg.adminEmail || EMAILJS_ADMIN,
    name:     fromName,
    replyTo:  fromEmail,
    subject:  `📩 Contact Form: ${subject}`,
    message:  `From: ${fromName} (${fromEmail})\n\nSubject: ${subject}\n\n${message}`
  });
}

/* 9. Payout processed */
async function emailPayoutProcessed({ sellerName, sellerEmail, amount }) {
  await _sendEmail({
    toEmail:  sellerEmail,
    name:     "KasiTaylored Studio",
    replyTo:  EMAILJS_ADMIN,
    subject:  `💰 Payout Processed — R${Number(amount).toFixed(2)}`,
    message:  `Hi ${sellerName},\n\nYour payout of R${Number(amount).toFixed(2)} has been processed.\n\nThis is your net earnings after the 10% platform commission.\n\nIf you have any questions, reply to this email.\n\n— KasiTaylored Studio`
  });
}
