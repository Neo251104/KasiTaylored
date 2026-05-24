/* =============================================================
   KasiTaylored Studio. db.js
   Single source of truth for all Supabase operations
   ============================================================= */

const SUPABASE_URL = "https://bswlamvaqfubboharbhp.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJzd2xhbXZhcWZ1YmJvaGFyYmhwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY2OTM2NjgsImV4cCI6MjA5MjI2OTY2OH0.d3lSSEOgcWAqioDvp5c0O8kZggeOaTP_WBwyyVa64KQ";

let _client = null;
function db() {
  if (_client) return _client;
  if (!window.supabase?.createClient) throw new Error("Supabase SDK not loaded");
  _client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  return _client;
}
window.db = db;

/* ── AUTH ── */
async function authSignUp(name, email, password, role = "buyer") {
  const { data, error } = await db().auth.signUp({
    email, password,
    options: { data: { name, role } }
  });
  if (error) throw error;

  /* Immediately upsert the profile so role is available on first login.
     The trigger does this too but may race with the session — this guarantees it. */
  if (data?.user?.id) {
    await db().from("profiles").upsert([{
      id:    data.user.id,
      email: email,
      name:  name,
      role:  role
    }], { onConflict: "id" });
  }

  return data;
}

async function authLogin(email, password) {
  const { data, error } = await db().auth.signInWithPassword({ email, password });
  if (error) throw error;

  /* Retry profile fetch up to 3 times — trigger may still be writing */
  let profile = null;
  for (let i = 0; i < 3; i++) {
    profile = await getProfile(data.user.id);
    if (profile?.role) break;
    await new Promise(r => setTimeout(r, 400));
  }
  return { ...data.user, name: profile?.name, role: profile?.role || "buyer" };
}

async function authLogout() {
  await db().auth.signOut();
}

async function authGetUser() {
  /* Use getSession() first — it restores from localStorage synchronously
     whereas getUser() makes a network round-trip and may race with page load */
  const { data: { session } } = await db().auth.getSession();
  const user = session?.user || null;
  if (!user) return null;
  let profile = null;
  for (let i = 0; i < 3; i++) {
    profile = await getProfile(user.id);
    if (profile?.role) break;
    await new Promise(r => setTimeout(r, 400));
  }
  return { ...user, name: profile?.name, role: profile?.role || "buyer", avatar_url: profile?.avatar_url };
}

/* ── PROFILES ── */
async function getProfile(userId) {
  const { data } = await db().from("profiles").select("*").eq("id", userId).single();
  return data;
}

async function updateProfile(userId, updates) {
  const { error } = await db().from("profiles").update(updates).eq("id", userId);
  if (error) throw error;
}

async function updatePassword(newPassword) {
  const { error } = await db().auth.updateUser({ password: newPassword });
  if (error) throw error;
}

/* ── STORAGE. product images ── */
async function uploadProductImage(file, sellerId) {
  const ext  = file.name.split(".").pop();
  const path = `products/${sellerId}/${Date.now()}.${ext}`;
  const { error } = await db().storage.from("product-images").upload(path, file, { upsert: false });
  if (error) throw error;
  const { data } = db().storage.from("product-images").getPublicUrl(path);
  return data.publicUrl;
}

async function uploadAvatar(file, userId) {
  const ext  = file.name.split(".").pop();
  const path = `avatars/${userId}.${ext}`;
  const { error } = await db().storage.from("avatars").upload(path, file, { upsert: true });
  if (error) throw error;
  const { data } = db().storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

/* ── PRODUCTS ── */
async function getProducts(filters = {}) {
  let q = db().from("products").select("*"); // seller_name already stored on row — no JOIN needed
  if (filters.seller_id) q = q.eq("seller_id", filters.seller_id);
  if (filters.category)  q = q.eq("category", filters.category);
  if (filters.search)    q = q.ilike("name", `%${filters.search}%`);
  q = q.gt("quantity", 0).order("created_at", { ascending: false });
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

async function getProduct(id) {
  // maybeSingle() returns null (not error) when no row found, avoiding PGRST116 throws
  const { data, error } = await db().from("products").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data; // null if not found
}

async function addProduct(product) {
  const { data: { user } } = await db().auth.getUser();
  const { data, error } = await db().from("products").insert([{
    seller_id:   user.id,
    seller_name: product.seller_name,
    name:        product.name,
    price:       product.price,
    category:    product.category,
    quantity:    product.quantity,
    description: product.description,
    sizes:       product.sizes,
    image_url:   product.image_url,
    images:      product.images
  }]).select().single();
  if (error) throw error;
  return data;
}

async function updateProduct(id, updates) {
  const { error } = await db().from("products").update(updates).eq("id", id);
  if (error) throw error;
}

async function deleteProduct(id) {
  const { error } = await db().from("products").delete().eq("id", id);
  if (error) throw error;
}

async function decrementStock(productId) {
  const { error } = await db().rpc("decrement_stock", { product_id: productId });
  if (error) {
    const { data } = await db().from("products").select("quantity").eq("id", productId).single();
    if (data?.quantity > 0) {
      await db().from("products").update({ quantity: data.quantity - 1 }).eq("id", productId);
    }
  }
}

/* ── CART. Supabase only, no localStorage ── */
async function getCart() {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return [];
  const { data, error } = await db().from("cart_items")
    .select("*, products(id, name, price, image_url, images, category, quantity, sizes, seller_name)")
    .eq("user_id", user.id);
  if (error) throw error;
  return (data || []).map(item => ({
    cartItemId: item.id,
    id:         item.product_id,
    name:       item.products?.name        || item.name,
    price:      item.products?.price       || item.price,
    image:      item.products?.image_url   || (item.products?.images?.[0]) || "",
    category:   item.products?.category   || "",
    seller:     item.products?.seller_name || "",
    size:       item.size || "",
    qty:        item.qty  || 1
  }));
}

async function addToCart(productId, size, qty = 1) {
  const { data: { user } } = await db().auth.getUser();
  if (!user) throw new Error("Please log in to add items to your cart.");
  /* Check if already in cart. update qty instead */
  const { data: existing } = await db().from("cart_items")
    .select("id, qty").eq("user_id", user.id)
    .eq("product_id", productId).eq("size", size || "").single();
  if (existing) {
    await db().from("cart_items").update({ qty: existing.qty + qty }).eq("id", existing.id);
  } else {
    const { error } = await db().from("cart_items").insert([{
      user_id: user.id, product_id: productId, size: size || "", qty
    }]);
    if (error) throw error;
  }
}

async function updateCartQty(cartItemId, qty) {
  if (qty < 1) { await removeCartItem(cartItemId); return; }
  await db().from("cart_items").update({ qty }).eq("id", cartItemId);
}

async function removeCartItem(cartItemId) {
  await db().from("cart_items").delete().eq("id", cartItemId);
}

async function clearCart() {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return;
  await db().from("cart_items").delete().eq("user_id", user.id);
}

/* ── ORDERS ── */
async function saveOrder(cartItems, buyerInfo, discountCode, finalTotal) {
  const { data: { user } } = await db().auth.getUser();
  const ref = "KT-" + Date.now().toString().slice(-8).toUpperCase();
  /* Insert order */
  const { data: order, error: oErr } = await db().from("orders").insert([{
    ref,
    buyer_id:    user?.id,
    buyer_name:  buyerInfo.name,
    buyer_email: buyerInfo.email,
    buyer_phone: buyerInfo.phone,
    address:     buyerInfo.address,
    total:       finalTotal,
    discount:    discountCode || null,
    status:      "Order Placed"
  }]).select().single();
  if (oErr) throw oErr;
  /* Insert order items */
  const items = cartItems.map(item => ({
    order_id:   order.id,
    product_id: item.id,
    name:       item.name,
    price:      item.price,
    qty:        item.qty || 1,
    size:       item.size || "",
    seller:     item.seller || "",
    image:      item.image || ""
  }));
  const { error: iErr } = await db().from("order_items").insert(items);
  if (iErr) throw iErr;
  localStorage.setItem("lastOrderRef", ref);
  return { ...order, items };
}

async function getMyOrders() {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return [];
  const { data, error } = await db().from("orders")
    .select("*, order_items(*)")
    .eq("buyer_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function getAllOrders() {
  const { data, error } = await db().from("orders")
    .select("*, order_items(*)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function getSellerOrders(sellerId) {
  /* Get orders that contain products from this seller via order_items */
  const { data, error } = await db().from("order_items")
    .select("*, orders(*)")
    .eq("seller", sellerId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function updateOrderStatus(orderId, status) {
  const { error } = await db().from("orders").update({ status }).eq("id", orderId);
  if (error) throw error;
}

/* ── REVIEWS ── */
async function getReviews(productId) {
  const { data, error } = await db().from("reviews")
    .select("*").eq("product_id", productId).order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function addReview(review) {
  const { data: { user } } = await db().auth.getUser();
  const { data, error } = await db().from("reviews").insert([{
    product_id:     review.productId,
    reviewer_id:    user?.id,
    reviewer_name:  review.reviewerName,
    reviewer_email: review.reviewerEmail,
    rating:         review.rating,
    text:           review.text,
    verified:       review.verified || false
  }]).select().single();
  if (error) throw error;
  return data;
}

async function deleteReview(reviewId) {
  await db().from("reviews").delete().eq("id", reviewId);
}

/* ── WISHLIST ── */
async function getWishlist() {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return [];
  const { data, error } = await db().from("wishlist")
    .select("*, products(id, name, price, image_url, images, category)").eq("user_id", user.id);
  if (error) throw error;
  return data || [];
}

async function toggleWishlist(productId) {
  const { data: { user } } = await db().auth.getUser();
  if (!user) throw new Error("Please log in.");
  const { data: existing } = await db().from("wishlist")
    .select("id").eq("user_id", user.id).eq("product_id", productId).single();
  if (existing) {
    await db().from("wishlist").delete().eq("id", existing.id);
    return false;
  } else {
    await db().from("wishlist").insert([{ user_id: user.id, product_id: productId }]);
    return true;
  }
}

async function isWishlisted(productId) {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return false;
  const { data } = await db().from("wishlist")
    .select("id").eq("user_id", user.id).eq("product_id", productId).single();
  return !!data;
}

/* ── MESSAGES ── */
async function getMessages(buyerEmail, sellerName) {
  const { data, error } = await db().from("messages")
    .select("*").eq("buyer_email", buyerEmail).eq("seller_name", sellerName)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

async function sendMessage(buyerEmail, sellerName, senderRole, text) {
  const { data, error } = await db().from("messages").insert([{
    buyer_email: buyerEmail, seller_name: sellerName, sender_role: senderRole, text, read: false
  }]).select().single();
  if (error) throw error;
  return data;
}

async function getConversations(role, identifier) {
  let q = db().from("messages").select("buyer_email, seller_name, text, created_at, read, sender_role");
  if (role === "buyer")  q = q.eq("buyer_email", identifier);
  if (role === "seller") q = q.eq("seller_name", identifier);
  const { data, error } = await q.order("created_at", { ascending: false });
  if (error) throw error;
  const seen = {};
  (data || []).forEach(m => {
    const key = `${m.buyer_email}_${m.seller_name}`;
    if (!seen[key]) seen[key] = { buyerEmail: m.buyer_email, sellerName: m.seller_name, lastMessage: m.text, lastDate: m.created_at, unread: 0 };
    if (!m.read && m.sender_role !== role) seen[key].unread++;
  });
  return Object.values(seen);
}

async function markMessagesRead(buyerEmail, sellerName, readerRole) {
  const senderRole = readerRole === "buyer" ? "seller" : "buyer";
  await db().from("messages").update({ read: true })
    .eq("buyer_email", buyerEmail).eq("seller_name", sellerName).eq("sender_role", senderRole);
}

/* ── NOTIFICATIONS ── */
async function pushNotification(userId, type, title, body) {
  await db().from("notifications").insert([{ user_id: userId, type, title, body }]);
}

async function getNotifications() {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return [];
  const { data, error } = await db().from("notifications")
    .select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data || [];
}

async function markNotificationsRead() {
  const { data: { user } } = await db().auth.getUser();
  if (!user) return;
  await db().from("notifications").update({ read: true }).eq("user_id", user.id);
}

/* ── BRAND PROFILES ── */
async function getBrands() {
  const { data, error } = await db().from("brand_profiles").select("*");
  if (error) throw error;
  return data || [];
}

async function getBrandBySlug(slug) {
  const { data } = await db().from("brand_profiles").select("*").eq("slug", slug).single();
  return data;
}

async function saveBrandProfile(profile) {
  const { data: { user } } = await db().auth.getUser();
  const { error } = await db().from("brand_profiles").upsert([{
    seller_id:   user.id,
    seller_name: profile.sellerName,
    brand_name:  profile.brandName,
    slug:        profile.slug,
    tagline:     profile.tagline,
    bio:         profile.bio,
    location:    profile.location,
    whatsapp:    profile.whatsapp,
    instagram:   profile.instagram,
    facebook:    profile.facebook,
    logo:        profile.logo,
    updated_at:  new Date().toISOString()
  }], { onConflict: "seller_name" });
  if (error) throw error;
}

/* ── SELLER PROFILES / BANKING ── */
async function getSellerProfile(sellerId) {
  const { data } = await db().from("seller_profiles").select("*").eq("seller_id", sellerId).single();
  return data;
}


async function getAllSellerProfiles() {
  /* Get all seller profiles by joining seller_profiles with profiles */
  const { data: sellers } = await db()
    .from('profiles')
    .select('id, name, email, role')
    .in('role', ['seller', 'owner']);

  if (!sellers || !sellers.length) return [];

  const sellerIds = sellers.map(s => s.id);
  const { data: bankingData } = await db()
    .from('seller_profiles')
    .select('*')
    .in('seller_id', sellerIds);

  return sellers.map(s => {
    const banking = (bankingData || []).find(b => b.seller_id === s.id) || {};
    return { ...banking, profiles: s };
  });
}

async function saveSellerBanking(banking) {
  const { data: { user } } = await db().auth.getUser();
  const { error } = await db().from("seller_profiles").upsert([{
    seller_id:      user.id,
    bank_name:      banking.bankName,
    account_name:   banking.accountName,
    account_number: banking.accountNumber,
    account_type:   banking.accountType,
    branch_code:    banking.branchCode,
    updated_at:     new Date().toISOString()
  }], { onConflict: "seller_id" });
  if (error) throw error;
}

/* ── DISCOUNT CODES ── */
async function getDiscountCodes(sellerName) {
  let q = db().from("discount_codes").select("*").order("created_at", { ascending: false });
  if (sellerName) q = q.eq("created_by", sellerName);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

async function addDiscountCode(code) {
  const { error } = await db().from("discount_codes").insert([{
    code:        code.code,
    type:        code.type,
    value:       code.value,
    min_order:   code.minOrder || 0,
    expiry_date: code.expiryDate || null,
    usage_limit: code.usageLimit || 0,
    usage_count: 0,
    active:      true,
    created_by:  code.createdBy,
  }]);
  if (error) throw error;
}

async function toggleDiscountCode(id, active) {
  const { error } = await db().from("discount_codes").update({ active }).eq("id", id);
  if (error) throw error;
}

async function deleteDiscountCode(id) {
  const { error } = await db().from("discount_codes").delete().eq("id", id);
  if (error) throw error;
}

async function validateCode(code, cartTotal) {
  const { data, error } = await db().from("discount_codes")
    .select("*").ilike("code", code.trim()).single();
  if (error || !data) return { valid: false, message: "Code not found." };
  if (!data.active) return { valid: false, message: "Code is no longer active." };
  if (data.expiry_date && new Date(data.expiry_date) < new Date()) return { valid: false, message: "Code has expired." };
  if (data.usage_limit > 0 && data.usage_count >= data.usage_limit) return { valid: false, message: "Code has reached its usage limit." };
  if (data.min_order > 0 && cartTotal < data.min_order) return { valid: false, message: `Minimum order of R${data.min_order} required.` };
  return { valid: true, code: data, message: "Code applied!" };
}

async function redeemCode(code) {
  await db().rpc("increment_code_usage", { code_str: code });
}

/* ── PAYOUTS ── */
async function getPayouts(sellerName) {
  const { data, error } = await db().from("payouts").select("*")
    .eq("seller_name", sellerName).order("paid_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function recordPayout(sellerName, upToDate) {
  await db().from("payouts").insert([{ seller_name: sellerName, up_to_date: upToDate }]);
}

/* ── REALTIME ── */
function subscribeToMessages(buyerEmail, sellerName, callback) {
  return db().channel(`msgs_${buyerEmail}_${sellerName}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages",
      filter: `buyer_email=eq.${buyerEmail}` }, p => callback(p.new))
    .subscribe();
}

function subscribeToNotifications(userId, callback) {
  return db().channel(`notifs_${userId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications",
      filter: `user_id=eq.${userId}` }, p => callback(p.new))
    .subscribe();
}

/* ── ANALYTICS ── */
async function getAnalytics() {
  const [orders, products, reviews] = await Promise.all([
    getAllOrders(),
    getProducts(),
    db().from("reviews").select("rating")
  ]);
  const completed = orders.filter(o => o.status !== "Cancelled");
  const revenue   = completed.reduce((s, o) => s + Number(o.total || 0), 0);
  const allItems  = orders.flatMap(o => o.order_items || []);
  const salesMap  = {};
  allItems.forEach(item => {
    if (!salesMap[item.product_id]) salesMap[item.product_id] = { name: item.name, sales: 0, revenue: 0, image: item.image || "" };
    salesMap[item.product_id].sales++;
    salesMap[item.product_id].revenue += Number(item.price || 0) * Number(item.qty || 1);
  });
  const topProducts = Object.values(salesMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  const ratings = (reviews.data || []).map(r => r.rating).filter(Boolean);
  const avgRating = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : 0;
  const buyerEmails = [...new Set(orders.map(o => o.buyer_email).filter(Boolean))];
  return { orders, completed, revenue, products, topProducts, avgRating, reviewCount: ratings.length, buyerCount: buyerEmails.length };
}
