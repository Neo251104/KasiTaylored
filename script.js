/* =============================================================
   KasiTaylored Studio. script.js
   All page logic. uses db.js for ALL data operations
   No localStorage for core data (users/products/orders/cart)
   ============================================================= */

const COMMISSION = 0.10; /* 10% platform fee */

/* ── Auth helpers ── */
function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem("kts_user")) || null; } catch { return null; }
}
function isLoggedIn() { return !!getCurrentUser(); }
function isOwner()    { const u = getCurrentUser(); return u?.role === "owner"; }
function isSeller()   { const u = getCurrentUser(); return u?.role === "seller" || u?.role === "owner"; }

async function refreshUser() {
  try {
    const u = await authGetUser();
    if (u) localStorage.setItem("kts_user", JSON.stringify(u));
    else   localStorage.removeItem("kts_user");
    return u;
  } catch(e) { return getCurrentUser(); }
}

/* ── Toast notifications ── */
function showToast(msg, type = "success") {
  const existing = document.getElementById("kts-toast");
  if (existing) existing.remove();
  const t = document.createElement("div");
  t.id = "kts-toast";
  const colors = { success: "#00e676", error: "#ff1744", warn: "#ffd600", info: "#2979ff" };
  t.style.cssText = `position:fixed;bottom:80px;left:50%;transform:translateX(-50%);
    background:#1a1a1a;color:${colors[type]||colors.success};border:1px solid ${colors[type]||colors.success};
    padding:12px 22px;border-radius:8px;font-size:14px;font-weight:600;z-index:9999;
    box-shadow:0 4px 20px rgba(0,0,0,.6);max-width:90vw;text-align:center;`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

/* ── Loading state ── */
function setLoading(containerId, show, msg = "Loading…") {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (show) el.innerHTML = `<div style="text-align:center;padding:40px;color:#606060;font-size:14px;">${msg}</div>`;
}

/* =============================================================
   CART. Supabase only via db.js
   ============================================================= */
let _cart = []; /* session cache */

async function loadCart() {
  try {
    _cart = await getCart();
    renderCart();
    refreshCartBadge();
  } catch(e) {
    _cart = [];
    renderCart();
  }
}

function refreshCartBadge() {
  const n = _cart.length;
  document.querySelectorAll("#cart-count").forEach(el => el.textContent = n);
}

async function handleAddToCart(productId, selectedSize, _productFallback) {
  if (!isLoggedIn()) {
    showToast("Please log in to add items to your cart.", "error");
    setTimeout(() => window.location.href = "login.html", 1200);
    return;
  }
  try {
    /* Get product details — use direct reference if passed (product page),
       otherwise find in cached list (shop grid) */
    const product = _productFallback
      || window._ktsProducts?.find(p => String(p.id) === String(productId));
    if (!product) { showToast("Product not found.", "error"); return; }
    if (product.quantity < 1) { showToast("This product is out of stock.", "warn"); return; }
    if (product.sizes?.length > 0 && !selectedSize) {
      /* FIX: Size picker only exists on product.html, not on shop grid cards.
         Redirect user there to pick a size instead of showing a dead-end error. */
      showToast("Please select a size on the product page.", "warn");
      setTimeout(() => window.location.href = `product.html?id=${productId}`, 900);
      return;
    }

    await addToCart(productId, selectedSize || "");
    _cart = await getCart();
    refreshCartBadge();
    showToast(`${product.name} added to cart!`);
  } catch(err) {
    showToast(err.message || "Failed to add to cart.", "error");
  }
}

function renderCart() {
  const container = document.getElementById("cart-items");
  if (!container) return;
  refreshCartBadge();

  if (!_cart.length) {
    container.innerHTML = `
      <div style="text-align:center;padding:60px 20px;">
        <div style="font-size:48px;margin-bottom:16px;"></div>
        <h3 style="font-size:22px;letter-spacing:2px;margin-bottom:10px;color:#3a3a3a;">YOUR CART IS EMPTY</h3>
        <p style="color:#606060;margin-bottom:24px;">Add some products to get started.</p>
        <a href="portfolio.html" class="btn">Browse Shop</a>
      </div>`;
    updateCartSummary(0);
    return;
  }

  let total = 0;
  let html = `<div class="cart-list">`;
  _cart.forEach((item, i) => {
    const subtotal = Number(item.price) * (item.qty || 1);
    total += subtotal;
    html += `
      <div class="cart-item" id="ci-${item.cartItemId}">
        ${item.image ? `<img src="${item.image}" alt="${item.name}" class="cart-thumb">` : ""}
        <div class="cart-item-info">
          <span class="cart-item-name">${item.name}</span>
          ${item.size ? `<span class="cat-badge small">Size: ${item.size}</span>` : ""}
          <span class="cart-item-price">R${Number(item.price).toFixed(2)}</span>
          <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
            <button class="qty-btn" data-id="${item.cartItemId}" data-action="dec">−</button>
            <span style="font-size:14px;font-weight:700;color:#f0f0f0;">${item.qty || 1}</span>
            <button class="qty-btn" data-id="${item.cartItemId}" data-action="inc">+</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
          <span style="font-size:15px;font-weight:700;color:#2979ff;">R${subtotal.toFixed(2)}</span>
          <button class="remove-cart-btn" data-id="${item.cartItemId}">Remove</button>
        </div>
      </div>`;
  });
  html += `</div>`;
  container.innerHTML = html;
  /* Append summary + checkout button after cart list */
  const container2 = document.getElementById("cart-items");
  if (container2) {
    const summary = document.createElement("div");
    summary.innerHTML = `
      <div class="cart-summary">
        <span style="color:#a0a0a0;">${_cart.length} item${_cart.length !== 1 ? "s" : ""}</span>
        <span>Total: <span class="cart-total" style="font-size:20px;font-weight:700;color:#ffd600;">R${total.toFixed(2)}</span></span>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        <a href="portfolio.html" class="btn" style="flex:1;text-align:center;background:transparent;border:1px solid #2a2a2a;color:#a0a0a0;">
          ← Continue Shopping
        </a>
        <a href="checkout.html" class="btn" style="flex:2;text-align:center;font-size:16px;padding:14px;">
          Proceed to Checkout →
        </a>
      </div>`;
    container2.appendChild(summary);
  }

  updateCartSummary(total);

  /* Wire qty buttons */
  container.querySelectorAll(".qty-btn").forEach(btn => {
    btn.addEventListener("click", async function() {
      const id  = this.dataset.id;
      const act = this.dataset.action;
      const item = _cart.find(c => c.cartItemId === id);
      if (!item) return;
      const newQty = (item.qty || 1) + (act === "inc" ? 1 : -1);
      try {
        await updateCartQty(id, newQty);
        _cart = await getCart();
        renderCart();
      } catch(e) { showToast("Failed to update quantity.", "error"); }
    });
  });

  /* Wire remove buttons */
  container.querySelectorAll(".remove-cart-btn").forEach(btn => {
    btn.addEventListener("click", async function() {
      try {
        await removeCartItem(this.dataset.id);
        _cart = await getCart();
        renderCart();
        showToast("Item removed from cart.", "info");
      } catch(e) { showToast("Failed to remove item.", "error"); }
    });
  });
}

function updateCartSummary(total) {
  document.querySelectorAll(".cart-total").forEach(el => el.textContent = `R${total.toFixed(2)}`);
  document.querySelectorAll(".cart-count-summary").forEach(el => el.textContent = _cart.length);
}

/* =============================================================
   SHOP / PORTFOLIO
   ============================================================= */
async function loadShop(filters = {}) {
  const grid = document.getElementById("products-grid") || document.getElementById("seller-products-shop");
  if (!grid) return;

  setLoading(grid.id, true, "Loading products…");

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("search"))   filters.search   = params.get("search");
    if (params.get("category")) filters.category = params.get("category");

    const products = await getProducts(filters);
    window._ktsProducts = products;

    if (!products.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px 20px;">
        <div style="font-size:40px;margin-bottom:12px;"></div>
        <div style="font-size:16px;font-weight:700;color:#3a3a3a;margin-bottom:8px;">No products found</div>
        <div style="font-size:13px;color:#606060;">Try adjusting your filters or search term.</div>
      </div>`;
      return;
    }

    grid.innerHTML = products.map(p => renderProductCard(p)).join("");

    /* Wire add to cart */
    grid.querySelectorAll(".add-to-cart-btn").forEach(btn => {
      btn.addEventListener("click", function() {
        handleAddToCart(this.dataset.id, null);
      });
    });
    /* Wire wishlist */
    grid.querySelectorAll(".heart-btn").forEach(btn => {
      btn.addEventListener("click", async function() {
        if (!isLoggedIn()) { showToast("Please log in to save items.", "error"); return; }
        try {
          const wishlisted = await toggleWishlist(this.dataset.id);
          this.textContent = wishlisted ? "♥" : "♡";
          this.classList.toggle("hearted", wishlisted);
          showToast(wishlisted ? "Saved to wishlist!" : "Removed from wishlist.", "info");
        } catch(e) { showToast(e.message, "error"); }
      });
    });
  } catch(err) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:#ff1744;">Failed to load products. Please refresh.</div>`;
    console.error(err);
  }
  // FIX: re-run filter engine after products are loaded so category buttons work immediately
  if (typeof tagSellerProductsWithBrand === "function") tagSellerProductsWithBrand();
  if (typeof initFilterEngine === "function") initFilterEngine();
}

function renderProductCard(p) {
  const img = p.image_url || (p.images?.[0]) || "";
  const stars = "★".repeat(Math.round(Number(p.avg_rating || 0)));
  return `
    <div class="product-card" data-category="${(p.category||"other").toLowerCase()}" data-price="${Number(p.price||0)}" data-rating="${Number(p.avg_rating||0)}" data-brand="${(p.seller_name||"").toLowerCase()}">
      <a href="product.html?id=${p.id}">
        ${img ? `<img src="${img}" alt="${p.name}" loading="lazy">` : `<div style="height:200px;background:#1a1a1a;display:flex;align-items:center;justify-content:center;font-size:48px;"></div>`}
        ${p.category ? `<span class="cat-badge">${p.category}</span>` : ""}
        <h3>${p.name}</h3>
        <p>R${Number(p.price).toFixed(2)}</p>
        ${stars ? `<div style="color:#ffd600;font-size:14px;">${stars}</div>` : ""}
      </a>
      <div class="card-actions">
        <button class="btn add-to-cart-btn" data-id="${p.id}">Add to Cart</button>
        <button class="heart-btn" data-id="${p.id}" title="Save to wishlist">♡</button>
      </div>
    </div>`;
}

/* =============================================================
   PRODUCT DETAIL PAGE
   ============================================================= */
async function loadProductPage() {
  const body = document.getElementById("product-body");
  const reviewsSection = document.getElementById("reviews-section");
  if (!body) return;

  const params  = new URLSearchParams(window.location.search);
  const id      = params.get("id");
  if (!id) { body.innerHTML = "<h2>Product not found.</h2>"; return; }

  try {
    const product = await getProduct(id);
    if (!product) { body.innerHTML = "<h2>Product not found.</h2>"; return; }

    window._ktsProducts = window._ktsProducts || [product];
    if (!window._ktsProducts.find(p => p.id === product.id)) window._ktsProducts.push(product);

    document.title = `${product.name} | KasiTaylored Studio`;
    const imgs = product.images?.length ? product.images : (product.image_url ? [product.image_url] : []);
    let galleryHTML = "";

    if (imgs.length === 0) {
      galleryHTML = `<div class="product-image-wrap" style="height:300px;display:flex;align-items:center;justify-content:center;font-size:64px;"></div>`;
    } else if (imgs.length === 1) {
      galleryHTML = `<div class="product-image-wrap"><img src="${imgs[0]}" alt="${product.name}" id="gallery-main"></div>`;
    } else {
      galleryHTML = `
        <div class="product-image-wrap" style="position:relative;">
          <img src="${imgs[0]}" alt="${product.name}" id="gallery-main" style="width:100%;border-radius:12px;transition:opacity .2s;">
          <button id="gallery-prev" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;background:rgba(0,0,0,.6);border:1px solid #2a2a2a;color:white;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;min-height:unset;">‹</button>
          <button id="gallery-next" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;background:rgba(0,0,0,.6);border:1px solid #2a2a2a;color:white;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;min-height:unset;">›</button>
          <div id="gallery-counter" style="position:absolute;bottom:10px;right:12px;background:rgba(0,0,0,.6);color:white;font-size:12px;padding:3px 10px;border-radius:20px;">1/${imgs.length}</div>
        </div>`;
    }

    body.innerHTML = `
      <section class="product-container">
        ${galleryHTML}
        <div class="product-info">
          ${product.category ? `<span class="cat-badge">${product.category}</span>` : ""}
          <h2>${product.name}</h2>
          <p class="product-price">R${Number(product.price).toFixed(2)}</p>
          <p class="product-desc">${product.description || "Authentic township fashion designed by local creators."}</p>
          ${product.sizes?.length ? `
            <div class="size-selector-wrap">
              <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#606060;margin-bottom:8px;">Select Size</div>
              <div id="size-buttons">${product.sizes.map(s => `<button type="button" class="size-opt" data-size="${s}">${s}</button>`).join("")}</div>
            </div>` : ""}
          <div class="card-actions" id="product-actions"></div>
        </div>
      </section>`;

    /* Gallery navigation */
    if (imgs.length > 1) {
      let idx = 0;
      const mainImg = document.getElementById("gallery-main");
      const counter = document.getElementById("gallery-counter");
      function goTo(n) {
        idx = (n + imgs.length) % imgs.length;
        mainImg.style.opacity = "0";
        setTimeout(() => { mainImg.src = imgs[idx]; mainImg.style.opacity = "1"; counter.textContent = `${idx+1}/${imgs.length}`; }, 150);
      }
      document.getElementById("gallery-prev").addEventListener("click", () => goTo(idx - 1));
      document.getElementById("gallery-next").addEventListener("click", () => goTo(idx + 1));
    }

    /* Size selection */
    let selectedSize = null;
    document.querySelectorAll(".size-opt").forEach(btn => {
      btn.addEventListener("click", function() {
        document.querySelectorAll(".size-opt").forEach(b => b.classList.remove("selected"));
        this.classList.add("selected");
        selectedSize = this.dataset.size;
      });
    });

    /* Add to cart button */
    const actions = document.getElementById("product-actions");
    const cartBtn = document.createElement("button");
    cartBtn.className = "btn"; cartBtn.textContent = "Add to Cart";
    cartBtn.addEventListener("click", () => handleAddToCart(product.id, selectedSize, product));
    actions.appendChild(cartBtn);

    /* Wishlist */
    const heartBtn = document.createElement("button");
    heartBtn.className = "heart-btn"; heartBtn.title = "Save to wishlist"; heartBtn.textContent = "♡";
    isWishlisted(product.id).then(w => { heartBtn.textContent = w ? "♥" : "♡"; if(w) heartBtn.classList.add("hearted"); }).catch(() => {});
    heartBtn.addEventListener("click", async function() {
      if (!isLoggedIn()) { showToast("Please log in.", "error"); return; }
      try { const w = await toggleWishlist(product.id); this.textContent = w ? "♥" : "♡"; this.classList.toggle("hearted", w); } catch(e) {}
    });
    actions.appendChild(heartBtn);

    /* Load reviews */
    if (reviewsSection) await loadReviews(product.id);

  } catch(err) {
    const msg = err?.message || String(err);
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">
      <div style="font-size:15px;font-weight:700;margin-bottom:8px;">Failed to load product.</div>
      <div style="font-size:12px;color:#a0a0a0;font-family:monospace;">${msg}</div>
    </div>`;
    console.error('[loadProductPage]', err);
  }
}

/* =============================================================
   REVIEWS
   ============================================================= */
async function loadReviews(productId) {
  const section = document.getElementById("reviews-section");
  if (!section) return;
  try {
    const reviews = await getReviews(productId);
    const user    = getCurrentUser();
    const canDelete = user && (user.role === "owner" || user.role === "seller");
    const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : 0;
    const alreadyReviewed = user && reviews.some(r => r.reviewer_email === user.email);

    let formHTML = "";
    if (!user) {
      formHTML = `<div class="login-prompt"><p>Log in to leave a review.</p><a href="login.html" class="btn">Log In</a></div>`;
    } else if (alreadyReviewed) {
      formHTML = `<div class="login-prompt"><p>You have already reviewed this product.</p></div>`;
    } else {
      formHTML = `
        <div class="review-form-card">
          <h4>WRITE A REVIEW</h4>
          <div class="star-picker" id="star-picker">
            <input type="radio" name="rating" id="s5" value="5"><label for="s5">★</label>
            <input type="radio" name="rating" id="s4" value="4"><label for="s4">★</label>
            <input type="radio" name="rating" id="s3" value="3"><label for="s3">★</label>
            <input type="radio" name="rating" id="s2" value="2"><label for="s2">★</label>
            <input type="radio" name="rating" id="s1" value="1"><label for="s1">★</label>
          </div>
          <textarea id="review-text" placeholder="Share your experience…" style="width:100%;min-height:90px;margin-top:10px;"></textarea>
          <button type="button" class="btn" id="submit-review-btn" style="margin-top:10px;">Submit Review</button>
        </div>`;
    }

    const listHTML = reviews.length
      ? reviews.map(r => `
          <div class="review-card" id="rv-${r.id}">
            <div class="review-card-header">
              <div class="reviewer-info">
                <span class="reviewer-name">${r.reviewer_name || "Anonymous"}</span>
                <div class="review-meta">
                  <span style="color:#ffd600;">${"★".repeat(r.rating)}</span>
                  <span class="review-date">${new Date(r.created_at).toLocaleDateString("en-ZA",{day:"numeric",month:"short",year:"numeric"})}</span>
                  ${r.verified ? `<span class="verified-badge">✔ Verified Purchase</span>` : ""}
                </div>
              </div>
              ${canDelete ? `<button class="review-delete" data-id="${r.id}">Delete</button>` : ""}
            </div>
            <p class="review-text">${r.text}</p>
          </div>`).join("")
      : `<div class="no-reviews">No reviews yet. Be the first to review this product.</div>`;

    section.className = "reviews-section";
    section.innerHTML = `
      <div class="reviews-header">
        <h3>CUSTOMER REVIEWS</h3>
        ${reviews.length ? `<span style="color:#a0a0a0;font-size:13px;">${reviews.length} review${reviews.length!==1?"s":""} · ${avg} avg</span>` : ""}
      </div>
      ${formHTML}
      <div id="reviews-list">${listHTML}</div>`;

    const submitBtn = document.getElementById("submit-review-btn");
    if (submitBtn) {
      submitBtn.addEventListener("click", async function() {
        const ratingInput = document.querySelector('input[name="rating"]:checked');
        if (!ratingInput) { showToast("Please select a star rating.", "warn"); return; }
        const text = document.getElementById("review-text")?.value.trim();
        if (!text) { showToast("Please write your review.", "warn"); return; }
        const u = getCurrentUser();
        try {
          await addReview({ productId, reviewerName: u.name||"Anonymous", reviewerEmail: u.email, rating: parseInt(ratingInput.value), text, verified: false });
          showToast("Review submitted!");
          // Notify admin of new review
          if (typeof emailNewReview === "function") {
            const prod = window._ktsProducts?.find(p => String(p.id) === String(productId));
            emailNewReview({
              reviewerName:  u.name || "Anonymous",
              reviewerEmail: u.email || "",
              productName:   prod?.name || "Unknown Product",
              rating:        parseInt(ratingInput.value),
              reviewText:    text,
            });
          }
          await loadReviews(productId);
        } catch(e) { showToast(e.message, "error"); }
      });
    }

    section.querySelectorAll(".review-delete").forEach(btn => {
      btn.addEventListener("click", async function() {
        if (!confirm("Delete this review?")) return;
        try { await deleteReview(this.dataset.id); await loadReviews(productId); } catch(e) { showToast(e.message, "error"); }
      });
    });
  } catch(err) { console.error("Reviews error:", err); }
}

/* =============================================================
   SELLER DASHBOARD
   ============================================================= */
async function loadSellerDashboard() {
  const grid = document.getElementById("seller-products");
  if (!grid) return;
  const user = getCurrentUser();
  if (!user) return;

  try {
    const products = await getProducts({ seller_id: user.id });
    window._ktsProducts = products;

    if (!products.length) {
      grid.innerHTML = `<div style="text-align:center;padding:40px;color:#606060;">No products yet. Add your first product above.</div>`;
      return;
    }

    grid.innerHTML = products.map(p => `
      <div class="seller-card" id="sp-${p.id}">
        ${(p.image_url||p.images?.[0]) ? `<img src="${p.image_url||p.images[0]}" alt="${p.name}" style="width:100%;height:160px;object-fit:cover;border-radius:8px;margin-bottom:10px;">` : ""}
        <div class="seller-card-name">${p.name}</div>
        <div style="font-size:14px;color:#2979ff;margin:4px 0;">R${Number(p.price).toFixed(2)}</div>
        <div style="font-size:12px;color:#606060;margin-bottom:8px;">Stock: ${p.quantity} ${p.quantity<=5&&p.quantity>0?"️":p.quantity===0?"":""}</div>
        <span class="cat-badge">${p.category||""}</span>
        <div class="card-actions" style="margin-top:10px;">
          <button class="btn-delete" data-id="${p.id}">Delete</button>
        </div>
      </div>`).join("");

    grid.querySelectorAll(".btn-delete").forEach(btn => {
      btn.addEventListener("click", async function() {
        if (!confirm("Delete this product?")) return;
        try { await deleteProduct(this.dataset.id); showToast("Product deleted."); await loadSellerDashboard(); } catch(e) { showToast(e.message, "error"); }
      });
    });

    /* Update earnings display */
    const earningsEl = document.getElementById("seller-earnings");
    if (earningsEl) {
      try {
        const orders = await getAllOrders();
        const myItems = orders.flatMap(o => (o.order_items||[]).filter(i => i.seller === user.name));
        const gross   = myItems.reduce((s, i) => s + Number(i.price||0) * Number(i.qty||1), 0);
        earningsEl.textContent = `R${(gross * (1 - COMMISSION)).toFixed(2)}`;
      } catch(e) {}
    }
  } catch(err) { showToast("Failed to load products: " + err.message, "error"); }
}

/* ── Add product form ── */
async function handleAddProduct(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) { showToast("Please log in first.", "error"); return; }

  const name     = document.getElementById("productName")?.value.trim();
  const price    = parseFloat(document.getElementById("productPrice")?.value);
  const category = document.getElementById("productCategory")?.value;
  const quantity = parseInt(document.getElementById("productQuantity")?.value);
  const desc     = document.getElementById("productDesc")?.value.trim();
  const sizes    = [...document.querySelectorAll(".size-checkbox:checked")].map(cb => cb.value);
  // FIX: check both File objects and base64 previews — both maintained in sync by seller.html
  const files        = window.galleryImageFiles || [];
  const previewCount = (window.galleryImages || []).length;

  if (!name || !price || !category || !quantity) { showToast("Please fill in all required fields.", "warn"); return; }
  if (!files.length && !previewCount) { showToast("Please add at least one product image.", "warn"); return; }
  if (!files.length && previewCount > 0) { showToast("Images still loading, please try again in a moment.", "warn"); return; }

  const submitBtn = document.querySelector("#addProductForm button[type='submit']");
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Uploading images…"; }

  try {
    /* Upload images to Supabase Storage */
    const imageUrls = [];
    for (const file of files) {
      const url = await uploadProductImage(file, user.id);
      imageUrls.push(url);
    }
    if (submitBtn) submitBtn.textContent = "Saving product…";

    await addProduct({
      seller_name: user.name,
      name, price, category, quantity,
      description: desc,
      sizes,
      image_url: imageUrls[0] || "",
      images:    imageUrls
    });

    showToast("Product added successfully!");
    /* Email admin about new listing */
    try {
      if (typeof emailNewProductListed === "function") {
        emailNewProductListed({
          sellerName:      user.name,
          productName:     name,
          productPrice:    price,
          productCategory: category
        });
      }
    } catch(e) {}
    // Notify admin of new product listing
    if (typeof emailNewProductListed === "function") {
      const u = getCurrentUser();
      emailNewProductListed({
        sellerName:      u?.name || "Unknown Seller",
        productName:     name,
        productPrice:    price,
        productCategory: category,
      });
    }
    e.target.reset();
    document.querySelectorAll(".size-checkbox").forEach(cb => cb.checked = false);
    if (window.galleryImageFiles) window.galleryImageFiles.length = 0;
    if (window.galleryImages)     window.galleryImages.length = 0;
    const prev = document.getElementById("gallery-previews");
    if (prev) prev.innerHTML = "";
    const lbl = document.getElementById("img-count-label");
    if (lbl) lbl.textContent = "0 / 5 added";
    const addWrap = document.getElementById("gallery-add-btn-wrap");
    if (addWrap) addWrap.style.display = "flex";
    await loadSellerDashboard();
  } catch(err) {
    showToast("Error: " + err.message, "error");
  } finally {
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Add Product"; }
  }
}

/* =============================================================
   CHECKOUT
   ============================================================= */
async function loadCheckout() {
  const container = document.getElementById("checkout-container");
  if (!container) return;

  try {
    _cart = await getCart();
  } catch(e) { _cart = []; }

  if (!_cart.length) {
    container.innerHTML = `<div style="text-align:center;padding:60px 20px;"><p style="color:#606060;margin-bottom:20px;">Your cart is empty.</p><a href="portfolio.html" class="btn">Browse Shop</a></div>`;
    return;
  }

  const total = _cart.reduce((s, i) => s + Number(i.price) * (i.qty||1), 0);
  let discount = 0;
  let appliedCode = null;

  /* Render order summary */
  const summaryEl = document.getElementById("order-summary");
  if (summaryEl) {
    summaryEl.innerHTML = _cart.map(item => `
      <div class="order-item">
        ${item.image ? `<img src="${item.image}" alt="${item.name}" style="width:50px;height:50px;object-fit:cover;border-radius:6px;">` : ""}
        <div style="flex:1;">
          <div class="order-item-name">${item.name}${item.size ? ` (${item.size})` : ""}</div>
          <div style="font-size:12px;color:#606060;">x${item.qty||1}</div>
        </div>
        <div class="order-item-price">R${(Number(item.price)*(item.qty||1)).toFixed(2)}</div>
      </div>`).join("");
  }

  /* Update total display */
  function updateTotals() {
    const final = Math.max(0, total - discount);
    document.querySelectorAll("#checkout-total").forEach(el => el.textContent = `R${final.toFixed(2)}`);
    document.querySelectorAll("#checkout-subtotal").forEach(el => el.textContent = `R${total.toFixed(2)}`);
    document.querySelectorAll("#checkout-discount").forEach(el => el.textContent = discount > 0 ? `-R${discount.toFixed(2)}` : "R0.00");
  }
  updateTotals();

  /* Promo code */
  const promoBtn = document.getElementById("promo-apply");
  if (promoBtn) {
    promoBtn.addEventListener("click", async function() {
      const code = document.getElementById("promo-input")?.value.trim();
      if (!code) { showToast("Enter a promo code.", "warn"); return; }
      try {
        const result = await validateCode(code, total);
        if (!result.valid) { showToast(result.message, "error"); return; }
        appliedCode = result.code;
        discount = result.code.type === "percent" ? total * (result.code.value / 100) : result.code.value;
        showToast(result.message);
        updateTotals();
      } catch(e) { showToast("Failed to apply code.", "error"); }
    });
  }

  /* PayFast submit */
  const payBtn = document.getElementById("pay-btn");
  if (payBtn) {
    payBtn.addEventListener("click", async function(e) {
      e.preventDefault();
      const name    = document.getElementById("buyer-name")?.value.trim();
      const email   = document.getElementById("buyer-email")?.value.trim();
      const phone   = document.getElementById("buyer-phone")?.value.trim();
      const address = document.getElementById("buyer-address")?.value.trim();
      if (!name || !email || !address) { showToast("Please fill in all delivery details.", "warn"); return; }

      this.disabled = true; this.textContent = "Processing…";
      try {
        const finalTotal = Math.max(0, total - discount);
        const _cartSnapshot = [..._cart]; /* snapshot before clearing */
        const order = await saveOrder(_cart, { name, email, phone, address, discount: appliedCode?.code, finalTotal });
        if (appliedCode) await redeemCode(appliedCode.code);

        // Send order emails (buyer confirmation + admin notification)
        if (typeof emailOrderPlaced === "function") {
          emailOrderPlaced({
            buyerName:       name,
            buyerEmail:      email,
            orderRef:        order.ref || "KT-" + Date.now().toString().slice(-6),
            orderTotal:      finalTotal,
            orderItems:      _cart,
            deliveryAddress: address,
          });
        }

        await clearCart();
        _cart = [];
        refreshCartBadge();

        /* Send PayFast */
        submitPayFast({ name, email, total: finalTotal, ref: order.ref || "KT-" + Date.now().toString().slice(-6) });
      } catch(err) {
        showToast("Order failed: " + err.message, "error");
        this.disabled = false; this.textContent = "Pay Now";
      }
    });
  }
}

function submitPayFast({ name, email, total, ref }) {
  /* ── PayFast config ──────────────────────────────────────────
     Set SANDBOX = false and replace the IDs below with your real
     PayFast Merchant ID and Merchant Key from payfast.co.za
     ─────────────────────────────────────────────────────────── */
  const SANDBOX = false; /* true = test mode, false = live payments */
  const MERCHANT_ID  = "YOUR_MERCHANT_ID";   /* e.g. "12345678"    */
  const MERCHANT_KEY = "YOUR_MERCHANT_KEY";  /* e.g. "abc123xyz"   */
  const RETURN_URL   = window.location.origin + "/order-complete.html";
  const CANCEL_URL   = window.location.origin + "/cart.html";
  const BASE         = SANDBOX ? "https://sandbox.payfast.co.za/eng/process" : "https://www.payfast.co.za/eng/process";

  const form = document.createElement("form");
  form.method = "POST"; form.action = BASE;
  const fields = {
    merchant_id: MERCHANT_ID, merchant_key: MERCHANT_KEY,
    return_url: RETURN_URL, cancel_url: CANCEL_URL,
    name_first: name.split(" ")[0], name_last: name.split(" ").slice(1).join(" ") || " ",
    email_address: email,
    amount: total.toFixed(2),
    item_name: `KasiTaylored Order ${ref}`,
    m_payment_id: ref
  };
  Object.entries(fields).forEach(([k, v]) => {
    const inp = document.createElement("input");
    inp.type = "hidden"; inp.name = k; inp.value = v;
    form.appendChild(inp);
  });
  document.body.appendChild(form);
  form.submit();
}

/* =============================================================
   ORDERS. buyer view
   ============================================================= */
async function loadOrders() {
  const container = document.getElementById("orders-container");
  if (!container) return;
  const user = getCurrentUser();
  if (!user) { container.innerHTML = `<div style="text-align:center;padding:40px;"><p style="color:#606060;margin-bottom:16px;">Please log in to view your orders.</p><a href="login.html" class="btn">Log In</a></div>`; return; }

  setLoading("orders-container", true, "Loading orders…");
  try {
    const orders = await getMyOrders();
    if (!orders.length) {
      container.innerHTML = `<div style="text-align:center;padding:60px 20px;"><div style="font-size:48px;margin-bottom:16px;"></div><h3 style="color:#3a3a3a;margin-bottom:10px;">No orders yet</h3><a href="portfolio.html" class="btn">Start Shopping</a></div>`;
      return;
    }
    const STATUSES = ["Order Placed","Processing","Shipped","Out for Delivery","Delivered","Cancelled"];
    container.innerHTML = orders.map(order => {
      const items = order.order_items || [];
      const statusIdx = STATUSES.indexOf(order.status);
      const stepHTML = STATUSES.slice(0, 5).map((s, i) => `
        <div class="timeline-step ${i <= statusIdx ? "done" : ""}">
          <div class="timeline-dot"></div>
          <div class="timeline-label">${s}</div>
        </div>`).join("");
      return `
        <div class="order-card">
          <div class="order-card-header">
            <div>
              <div class="order-ref">${order.ref}</div>
              <div class="order-date">${new Date(order.created_at).toLocaleDateString("en-ZA",{day:"numeric",month:"short",year:"numeric"})}</div>
            </div>
            <div style="text-align:right;">
              <div class="order-total">R${Number(order.total).toFixed(2)}</div>
              <span class="order-status-badge status-${(order.status||"").toLowerCase().replace(/\s/g,"-")}">${order.status}</span>
            </div>
          </div>
          <div class="order-timeline">${stepHTML}</div>
          <div class="order-items-list">${items.map(i => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #1a1a1a;">
              ${i.image ? `<img src="${i.image}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;">` : ""}
              <div style="flex:1;font-size:13px;color:#f0f0f0;">${i.name}${i.size?` (${i.size})`:""}</div>
              <div style="font-size:13px;color:#2979ff;">R${Number(i.price).toFixed(2)} x${i.qty||1}</div>
            </div>`).join("")}
          </div>
        </div>`;
    }).join("");
  } catch(err) {
    container.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load orders. Please refresh.</div>`;
  }
}

/* =============================================================
   MANAGE ORDERS. seller/owner view
   ============================================================= */
async function loadManageOrders() {
  const container = document.getElementById("manage-orders-body");
  if (!container) return;
  /* Sync auth before checking role */
  try { const _u = await authGetUser(); if (_u) localStorage.setItem("kts_user", JSON.stringify(_u)); } catch(e) {}
  if (!isSeller()) { container.innerHTML = `<div style="text-align:center;padding:60px;">Access denied.</div>`; return; }

  setLoading("manage-orders-body", true, "Loading orders…");
  try {
    const orders = await getAllOrders();
    if (!orders.length) {
      container.innerHTML = `<div style="text-align:center;padding:60px;color:#606060;">No orders yet.</div>`;
      return;
    }
    const STATUSES = ["Order Placed","Processing","Shipped","Out for Delivery","Delivered","Cancelled"];
    container.innerHTML = orders.map(order => {
      const items = order.order_items || [];
      return `
        <div class="order-manage-card" id="omc-${order.id}">
          <div class="order-manage-header">
            <div><span class="ref">${order.ref}</span> · <span class="buyer">${order.buyer_name||order.buyer_email||""}</span></div>
            <div><span class="total">R${Number(order.total).toFixed(2)}</span> · <span class="date">${new Date(order.created_at).toLocaleDateString("en-ZA",{day:"numeric",month:"short"})}</span></div>
          </div>
          <div style="font-size:13px;color:#a0a0a0;padding:8px 0;">${items.map(i=>`${i.name} x${i.qty||1}`).join(", ")}</div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px;">
            <select class="status-select" data-id="${order.id}" style="padding:8px 12px;background:#1a1a1a;border:1px solid #2a2a2a;border-radius:6px;color:#f0f0f0;font-size:13px;font-family:'Inter',sans-serif;">
              ${STATUSES.map(s => `<option value="${s}" ${s===order.status?"selected":""}>${s}</option>`).join("")}
            </select>
            <button class="btn save-status-btn" data-id="${order.id}" style="padding:8px 16px;font-size:13px;">Save</button>
          </div>
        </div>`;
    }).join("");

    container.querySelectorAll(".save-status-btn").forEach(btn => {
      btn.addEventListener("click", async function() {
        const id     = this.dataset.id;
        const sel    = container.querySelector(`.status-select[data-id="${id}"]`);
        const status = sel?.value;
        try {
          await updateOrderStatus(id, status);
          showToast("Order status updated!");
          /* Email buyer about status update */
          try {
            const ord = (await getAllOrders()).find(o => o.id === id);
            if (ord && typeof emailOrderStatusUpdate === "function") {
              emailOrderStatusUpdate({
                buyerName:  ord.buyer_name  || "",
                buyerEmail: ord.buyer_email || "",
                orderRef:   ord.ref         || "",
                newStatus:  status
              });
            }
          } catch(e) {}
        } catch(e) { showToast(e.message, "error"); }
      });
    });
  } catch(err) {
    container.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load orders.</div>`;
  }
}

/* =============================================================
   ANALYTICS. owner only
   ============================================================= */
async function loadAnalytics() {
  const body = document.getElementById("analytics-body");
  if (!body) return;
  if (!isSeller()) { body.innerHTML = `<div style="text-align:center;padding:60px;">Owner / Seller access only.</div>`; return; }

  setLoading("analytics-body", true, "Loading analytics…");
  try {
    const data = await getAnalytics();
    const { orders, completed, revenue, products, topProducts, avgRating, reviewCount, buyerCount } = data;
    const statusCounts = {};
    orders.forEach(o => { statusCounts[o.status] = (statusCounts[o.status]||0) + 1; });
    const lowStock = products.filter(p => p.quantity <= 5 && p.quantity > 0);
    const outStock  = products.filter(p => p.quantity === 0);

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:32px;">
        <h2 style="font-size:36px;letter-spacing:3px;">ANALYTICS</h2>
        <span style="font-size:12px;color:#606060;">Last updated: ${new Date().toLocaleString("en-ZA")}</span>
      </div>
      <div class="kpi-grid">
        ${kpi("blue","Total Revenue",`R${revenue.toFixed(2)}`,`${completed.length} completed orders`)}
        ${kpi("gold","Total Orders",orders.length,`${statusCounts["Cancelled"]||0} cancelled`)}
        ${kpi("green","Avg Order Value",`R${completed.length?((revenue/completed.length).toFixed(2)):"0.00"}`,"per completed order")}
        ${kpi("teal","Total Buyers",buyerCount,"unique buyer emails")}
        ${kpi("purple","Sellers / Brands",products.length,"products listed")}
        ${kpi("red","Total Reviews",reviewCount,avgRating>0?`${avgRating} avg rating`:"No ratings yet")}
      </div>
      <div class="analytics-grid">
        <div class="section-card">
          <div class="section-card-header"><span class="section-card-title">ORDERS BY STATUS</span><span class="section-badge">${orders.length} total</span></div>
          ${Object.entries(statusCounts).length
            ? Object.entries(statusCounts).map(([s,n])=>`<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #1a1a1a;font-size:13px;"><span style="color:#a0a0a0;">${s}</span><span style="font-weight:700;color:#f0f0f0;">${n}</span></div>`).join("")
            : `<div style="text-align:center;padding:20px;color:#606060;">No orders yet.</div>`}
        </div>
        <div class="section-card">
          <div class="section-card-header"><span class="section-card-title">TOP SELLING PRODUCTS</span><span class="section-badge">by revenue</span></div>
          ${topProducts.length
            ? topProducts.map((p,i)=>`<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #1a1a1a;">
                ${p.image?`<img src="${p.image}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;">` : ""}
                <div style="flex:1;font-size:13px;color:#f0f0f0;">${p.name}</div>
                <div style="font-size:13px;color:#2979ff;font-weight:700;">R${p.revenue.toFixed(0)}</div>
              </div>`).join("")
            : `<div style="text-align:center;padding:20px;color:#606060;">No sales data yet.</div>`}
        </div>
        <div class="section-card">
          <div class="section-card-header"><span class="section-card-title">REVIEWS SUMMARY</span><span class="section-badge">${reviewCount} reviews</span></div>
          <div style="text-align:center;padding:20px;">
            <div style="font-family:'Bebas Neue',sans-serif;font-size:56px;color:#ffd600;">${avgRating||" "}</div>
            <div style="color:#606060;font-size:13px;">average rating from ${reviewCount} review${reviewCount!==1?"s":""}</div>
          </div>
        </div>
        <div class="section-card">
          <div class="section-card-header"><span class="section-card-title">STOCK LEVELS</span>
            <span class="section-badge" style="${outStock.length?"background:rgba(255,23,68,.15);color:#ff1744;":"background:rgba(0,230,118,.1);color:#00e676;"}">${outStock.length?"${outStock.length} out":"All stocked"}</span>
          </div>
          ${lowStock.length||outStock.length
            ? [...outStock,...lowStock].map(p=>`<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #1a1a1a;font-size:13px;">
                <span style="color:#a0a0a0;">${p.name}</span>
                <span style="color:${p.quantity===0?"#ff1744":"#ffd600"};font-weight:700;">${p.quantity===0?"Out of stock":p.quantity+" left"}</span>
              </div>`).join("")
            : `<div style="text-align:center;padding:20px;color:#606060;">All products stocked.</div>`}
        </div>
      </div>`;
  } catch(err) {
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load analytics: ${err.message}</div>`;
  }
}

function kpi(color, label, value, sub) {
  return `<div class="kpi-card ${color}"><div class="kpi-label">${label}</div><div class="kpi-value ${color}">${value}</div><div class="kpi-sub">${sub}</div></div>`;
}

/* =============================================================
   EARNINGS
   ============================================================= */
async function loadEarnings(overrideSellerName) {
  const body = document.getElementById("earnings-body") || document.getElementById("page-body");
  if (!body) return;
  /* Sync auth before checking role */
  try { const _u = await authGetUser(); if (_u) localStorage.setItem("kts_user", JSON.stringify(_u)); } catch(e) {}
  const user = getCurrentUser();
  if (!user || !isSeller()) {
    body.innerHTML = `<div style="text-align:center;padding:60px;">Seller access required.</div>`;
    return;
  }

  try {
    /* ── Owner: build seller switcher then render ── */
    if (isOwner() && !overrideSellerName) {
      let allProfiles = [];
      try { allProfiles = await getAllSellerProfiles(); } catch(e) {}

      /* Fall back: extract unique seller names from orders */
      if (!allProfiles.length) {
        const orders = await getAllOrders();
        const names = [...new Set(orders.flatMap(o => (o.order_items||[]).map(i => i.seller)).filter(Boolean))];
        allProfiles = names.map(n => ({ profiles: { name: n }, bank_name: null, account_name: null, account_number: null, account_type: null, branch_code: null }));
      }

      const sellers = allProfiles.map(sp => sp.profiles?.name).filter(Boolean);
      const firstSeller = sellers[0] || null;

      const selectorHTML = sellers.length > 1
        ? `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span style="font-size:13px;color:#606060;">Viewing:</span>
            <select id="seller-pick" style="padding:9px 14px;background:#111;border:1px solid #2979ff;border-radius:6px;color:#f0f0f0;font-size:14px;font-family:'Inter',sans-serif;cursor:pointer;min-width:200px;">
              ${sellers.map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
           </div>`
        : sellers.length === 1
          ? `<span style="font-size:14px;color:#f0f0f0;font-weight:700;">${sellers[0]}</span>`
          : `<span style="font-size:13px;color:#606060;">No sellers yet.</span>`;

      body.innerHTML =
        `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:28px;">
          <h2 style="font-size:36px;letter-spacing:3px;">EARNINGS</h2>
          ${selectorHTML}
        </div>
        <div id="earnings-content"></div>`;

      const sel = document.getElementById('seller-pick');
      if (sel) sel.addEventListener('change', () => _renderSellerEarnings(sel.value, allProfiles));

      if (firstSeller) _renderSellerEarnings(firstSeller, allProfiles);
      else document.getElementById('earnings-content').innerHTML =
        `<div style="text-align:center;padding:60px;color:#606060;">No sales data yet.</div>`;
      return;
    }

    /* ── Seller viewing own earnings ── */
    const sellerName = overrideSellerName || user.name;
    let banking = null;
    try { banking = await getSellerProfile(user.id); } catch(e) {}
    await _renderSellerEarnings(sellerName, null, banking, isOwner());

  } catch(err) {
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load earnings: ${err.message}</div>`;
  }
}

async function _renderSellerEarnings(sellerName, allProfiles, bankingArg, ownerView) {
  const container = document.getElementById('earnings-content') || document.getElementById('page-body');
  if (!container) return;

  container.innerHTML = `<div style="text-align:center;padding:40px;color:#606060;">Loading...</div>`;

  try {
    const orders   = await getAllOrders();
    const myItems  = orders.flatMap(o =>
      (o.order_items||[]).filter(i => i.seller === sellerName && o.status !== 'Cancelled')
        .map(i => ({ ...i, order_id: o.id, order_date: o.created_at }))
    );
    const grossTotal = myItems.reduce((s, i) => s + Number(i.price||0) * Number(i.qty||1), 0);
    const commission = grossTotal * COMMISSION;
    const netTotal   = grossTotal - commission;

    const payouts  = await getPayouts(sellerName);
    const lastPaid = payouts.length ? new Date(payouts[0].up_to_date) : null;
    const pendingItems = myItems.filter(i =>
      !lastPaid || new Date(i.order_date||0) > lastPaid
    );
    const pendingGross = pendingItems.reduce((s, i) => s + Number(i.price||0) * Number(i.qty||1), 0);
    const pendingNet   = pendingGross * (1 - COMMISSION);
    const pendingComm  = pendingGross * COMMISSION;

    /* Resolve banking */
    let banking = bankingArg;
    if (!banking && allProfiles) {
      const sp = allProfiles.find(p => p.profiles?.name === sellerName);
      if (sp) banking = sp;
    }
    if (!banking) {
      try {
        /* Try fetching via brand_profiles to get seller_id, then seller_profiles */
        const { data: bp } = await db()
          .from('brand_profiles')
          .select('seller_id, seller_name')
          .eq('seller_name', sellerName)
          .single();
        if (bp && bp.seller_id) {
          const { data: sp } = await db()
            .from('seller_profiles')
            .select('*')
            .eq('seller_id', bp.seller_id)
            .single();
          if (sp) banking = sp;
        }
      } catch(e) {}
    }

    const isOwnerView = ownerView || isOwner();
    const hasBanking  = banking && (banking.bank_name || banking.account_number);

    /* ── KPI cards ── */
    const kpiHTML = `
      <div class="earnings-kpi">
        <div class="ekpi blue">  <div class="ekpi-label">Gross Revenue</div>  <div class="ekpi-value blue">R${grossTotal.toFixed(2)}</div>  <div class="ekpi-sub">${myItems.length} item(s) sold</div></div>
        <div class="ekpi red">   <div class="ekpi-label">Commission (10%)</div><div class="ekpi-value red">R${commission.toFixed(2)}</div>   <div class="ekpi-sub">Platform fee</div></div>
        <div class="ekpi green"> <div class="ekpi-label">Net Earnings</div>   <div class="ekpi-value green">R${netTotal.toFixed(2)}</div>    <div class="ekpi-sub">After commission</div></div>
        <div class="ekpi gold">  <div class="ekpi-label">Pending Payout</div> <div class="ekpi-value gold">R${pendingNet.toFixed(2)}</div>   <div class="ekpi-sub">Not yet paid out</div></div>
      </div>`;

    /* ── EFT Banking panel (owner only) ── */
    let eftHTML = '';
    if (isOwnerView && pendingNet > 0) {
      if (hasBanking) {
        eftHTML = `
          <div style="background:#0a0f0a;border:1px solid rgba(0,230,118,0.25);border-radius:14px;padding:22px;margin-top:20px;">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:20px;">
              <div style="font-family:'Bebas Neue',sans-serif;font-size:20px;letter-spacing:1.5px;color:#00e676;">EFT PAYOUT DETAILS</div>
              <span style="background:rgba(255,214,0,0.1);color:#ffd600;border:1px solid rgba(255,214,0,0.3);padding:5px 14px;border-radius:20px;font-size:12px;font-weight:700;">PENDING</span>
            </div>

            <div style="background:#0f1a0f;border:1px solid rgba(0,230,118,0.15);border-radius:10px;padding:18px;margin-bottom:16px;">
              <div style="font-size:11px;color:#606060;font-weight:700;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">Amount to EFT</div>
              <div style="font-family:'Bebas Neue',sans-serif;font-size:44px;color:#00e676;letter-spacing:2px;line-height:1;">R${pendingNet.toFixed(2)}</div>
              <div style="font-size:12px;color:#606060;margin-top:6px;">
                Gross R${pendingGross.toFixed(2)} &minus; 10% commission R${pendingComm.toFixed(2)} = <strong style="color:#00e676;">R${pendingNet.toFixed(2)}</strong>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
              ${_bankField('Bank', banking.bank_name)}
              ${_bankField('Account Holder', banking.account_name)}
              ${_bankField('Account Number', banking.account_number)}
              ${_bankField('Account Type', banking.account_type)}
              ${_bankField('Branch Code', banking.branch_code)}
              ${_bankField('Reference', sellerName + ' KTS')}
            </div>

            <div style="background:rgba(41,121,255,0.08);border:1px solid rgba(41,121,255,0.2);border-radius:8px;padding:12px 16px;margin-bottom:16px;font-size:12px;color:#a0a0a0;line-height:1.7;">
              <strong style="color:#2979ff;">How to pay:</strong> Open your banking app, go to Payments or Beneficiaries, add the details above, and send exactly <strong style="color:#f0f0f0;">R${pendingNet.toFixed(2)}</strong> with reference <strong style="color:#f0f0f0;">${sellerName} KTS</strong>. Once done, click Mark as Paid below.
            </div>

            <button class="mark-paid-btn" id="mark-paid-btn" style="width:100%;padding:14px;font-size:15px;letter-spacing:1px;">
              MARK AS PAID — R${pendingNet.toFixed(2)}
            </button>
          </div>`;
      } else {
        eftHTML = `
          <div style="background:#1a0f0a;border:1px solid rgba(255,214,0,0.2);border-radius:14px;padding:22px;margin-top:20px;">
            <div style="font-family:'Bebas Neue',sans-serif;font-size:18px;color:#ffd600;margin-bottom:10px;">BANKING DETAILS MISSING</div>
            <p style="font-size:13px;color:#a0a0a0;margin-bottom:16px;">
              ${sellerName} has not added their banking details yet. Ask them to go to
              <strong style="color:#f0f0f0;">My Brand</strong> and fill in their bank information before you can pay them out.
            </p>
            <div style="font-size:13px;color:#ffd600;font-weight:700;">Pending: R${pendingNet.toFixed(2)}</div>
          </div>`;
      }
    } else if (!isOwnerView && !hasBanking) {
      eftHTML = `
        <div style="background:#1a1000;border:1px solid rgba(255,214,0,0.2);border-radius:10px;padding:16px;margin-top:20px;">
          <div style="font-size:13px;color:#ffd600;font-weight:700;margin-bottom:6px;">Add your banking details</div>
          <div style="font-size:12px;color:#a0a0a0;margin-bottom:12px;">Your owner needs your banking details to pay you. Add them now so you don't miss a payout.</div>
          <a href="brand-setup.html" class="btn" style="font-size:13px;padding:10px 20px;">Go to My Brand</a>
        </div>`;
    } else if (isOwnerView && pendingNet <= 0) {
      eftHTML = `
        <div style="background:#0a120a;border:1px solid rgba(0,230,118,0.15);border-radius:10px;padding:16px;margin-top:20px;display:flex;align-items:center;gap:12px;">
          <div style="width:10px;height:10px;border-radius:50%;background:#00e676;flex-shrink:0;"></div>
          <div style="font-size:13px;color:#00e676;font-weight:700;">${sellerName} is all paid up. No pending payout.</div>
        </div>`;
    }

    /* ── Payout history ── */
    const historyRows = payouts.length
      ? payouts.map(p => `
          <div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid #1a1a1a;font-size:12px;">
            <span style="color:#606060;">Paid on ${new Date(p.paid_at).toLocaleDateString('en-ZA',{day:'numeric',month:'short',year:'numeric'})}</span>
            <span style="color:#00e676;font-weight:700;">Paid</span>
          </div>`).join('')
      : `<div style="font-size:12px;color:#606060;padding:10px 0;text-align:center;">No payout history yet.</div>`;

    const historyHTML = `
      <div class="section-card" style="margin-top:20px;">
        <div class="section-card-title">PAYOUT HISTORY</div>
        ${historyRows}
      </div>`;

    container.innerHTML = kpiHTML + eftHTML + historyHTML;

    /* Wire mark paid */
    const mpBtn = document.getElementById('mark-paid-btn');
    if (mpBtn) {
      mpBtn.addEventListener('click', async function() {
        if (!confirm('Confirm you have sent R' + pendingNet.toFixed(2) + ' to ' + sellerName + ' via EFT?')) return;
        try {
          await recordPayout(sellerName, new Date().toISOString());
          showToast('Payout recorded for ' + sellerName + '!');
          const sel = document.getElementById('seller-pick');
          if (sel) _renderSellerEarnings(sel.value, allProfiles, null, true);
          else loadEarnings(sellerName);
        } catch(e) { showToast(e.message, 'error'); }
      });
    }

  } catch(err) {
    container.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed: ${err.message}</div>`;
  }
}

function _bankField(label, value) {
  const val = value || '—';
  const copyable = value && value !== '—';
  return `
    <div style="background:#111;border:1px solid #1e1e1e;border-radius:8px;padding:12px 14px;">
      <div style="font-size:10px;color:#606060;font-weight:700;letter-spacing:1px;text-transform:uppercase;margin-bottom:4px;">${label}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="font-size:14px;font-weight:700;color:${copyable?'#f0f0f0':'#3a3a3a'};">${val}</div>
        ${copyable ? `<button onclick="navigator.clipboard.writeText('${val.replace(/'/g,"\'")}');showToast('Copied!','success')" style="background:none;border:1px solid #2a2a2a;border-radius:4px;padding:3px 8px;font-size:10px;color:#606060;cursor:pointer;font-family:'Inter',sans-serif;white-space:nowrap;" title="Copy">COPY</button>` : ''}
      </div>
    </div>`;
}


/* =============================================================
   NOTIFICATIONS
   ============================================================= */
async function loadNotifications() {
  const body = document.getElementById("page-body") || document.getElementById("notif-body");
  if (!body) return;
  if (!isLoggedIn()) { body.innerHTML = `<div style="text-align:center;padding:60px;"><a href="login.html" class="btn">Log In</a></div>`; return; }

  try {
    const notifs = await getNotifications();
    await markNotificationsRead();

    if (!notifs.length) {
      body.innerHTML = `<div style="text-align:center;padding:60px;color:#606060;"><div style="font-size:48px;margin-bottom:16px;"></div><div>No notifications yet.</div></div>`;
      return;
    }

    body.innerHTML = notifs.map(n => `
      <div style="background:#111;border:1px solid ${n.read?"#1a1a1a":"rgba(41,121,255,.3)"};border-radius:10px;padding:16px 20px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
          <div>
            <div style="font-size:14px;font-weight:700;color:#f0f0f0;margin-bottom:4px;">${n.title}</div>
            <div style="font-size:13px;color:#a0a0a0;">${n.body}</div>
          </div>
          <div style="font-size:11px;color:#606060;white-space:nowrap;">${new Date(n.created_at).toLocaleDateString("en-ZA",{day:"numeric",month:"short"})}</div>
        </div>
      </div>`).join("");
  } catch(err) {
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load notifications.</div>`;
  }
}

/* =============================================================
   WISHLIST
   ============================================================= */
async function loadWishlist() {
  const container = document.getElementById("wishlist-container");
  if (!container) return;
  if (!isLoggedIn()) {
    container.innerHTML = `<div style="text-align:center;padding:60px;"><p style="color:#606060;margin-bottom:20px;">Please log in to view your wishlist.</p><a href="login.html" class="btn">Log In</a></div>`;
    return;
  }
  try {
    const items = await getWishlist();
    if (!items.length) {
      container.innerHTML = `<div style="text-align:center;padding:60px;color:#606060;"><div style="font-size:48px;margin-bottom:16px;">♡</div><div style="margin-bottom:20px;">Your wishlist is empty.</div><a href="portfolio.html" class="btn">Browse Shop</a></div>`;
      return;
    }
    container.innerHTML = `<div class="grid">${items.map(item => {
      const p = item.products || {};
      const img = p.image_url || (p.images?.[0]) || "";
      return `<div class="product-card">
        <a href="product.html?id=${p.id}">
          ${img?`<img src="${img}" alt="${p.name}" loading="lazy">`:`<div style="height:200px;background:#1a1a1a;display:flex;align-items:center;justify-content:center;font-size:48px;"></div>`}
          <h3>${p.name||"Product"}</h3>
          <p>R${Number(p.price||0).toFixed(2)}</p>
        </a>
        <div class="card-actions">
          <button class="btn add-wish-cart" data-id="${p.id}">Add to Cart</button>
          <button class="btn-delete remove-wish" data-id="${p.id}">Remove</button>
        </div>
      </div>`;
    }).join("")}</div>`;

    container.querySelectorAll(".add-wish-cart").forEach(btn => {
      btn.addEventListener("click", function() { handleAddToCart(this.dataset.id, null); });
    });
    container.querySelectorAll(".remove-wish").forEach(btn => {
      btn.addEventListener("click", async function() {
        try { await toggleWishlist(this.dataset.id); showToast("Removed from wishlist.", "info"); await loadWishlist(); } catch(e) { showToast(e.message, "error"); }
      });
    });
  } catch(err) {
    container.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load wishlist.</div>`;
  }
}

/* =============================================================
   PROFILE
   ============================================================= */
async function loadProfile() {
  const body = document.getElementById("page-body");
  if (!body) return;
  const user = getCurrentUser();
  if (!user) {
    body.innerHTML = `<div style="text-align:center;padding:80px 20px;"><h3 style="font-size:26px;letter-spacing:2px;margin-bottom:12px;">NOT LOGGED IN</h3><a href="login.html" class="btn">Log In</a></div>`;
    return;
  }

  const initials = (user.name||"U").split(" ").map(w=>w[0]).join("").toUpperCase().slice(0,2);
  const roleColor = {owner:"#b388ff",seller:"#ffd600",buyer:"#2979ff"}[user.role]||"#2979ff";
  const roleLabel = {owner:"App Owner",seller:"Seller",buyer:"Buyer"}[user.role]||"Buyer";

  body.innerHTML = `
    <h2 style="margin-bottom:24px;">MY PROFILE</h2>
    <div class="profile-grid">
      <div class="avatar-card">
        <div class="avatar-wrap">
          <div class="avatar-circle" id="avatar-circle">${user.avatar_url?`<img src="${user.avatar_url}" alt="Avatar">`:`${initials}`}</div>
          <button class="avatar-edit-btn" id="avatar-edit-btn" title="Change photo"></button>
          <input type="file" id="avatar-file" class="avatar-file-input" accept="image/*">
        </div>
        <div class="profile-name">${user.name||"User"}</div>
        <div class="profile-email-display">${user.email||""}</div>
        <span class="role-badge" style="background:rgba(41,121,255,.1);color:${roleColor};border:1px solid rgba(41,121,255,.2);">${roleLabel}</span>
        <button class="btn" style="width:100%;margin-top:20px;background:transparent;border:1px solid #2a2a2a;color:#606060;" id="logout-btn">Log Out</button>
      </div>
      <div>
        <div class="edit-card">
          <div class="edit-card-title">DISPLAY NAME</div>
          <input type="text" id="edit-name" value="${user.name||""}" placeholder="Your full name">
          <button type="button" class="btn" id="save-name-btn" style="margin-top:10px;padding:10px 22px;">Save Name</button>
          <div class="save-feedback" id="name-feedback"></div>
        </div>
        <div class="edit-card">
          <div class="edit-card-title">CHANGE PASSWORD</div>
          <div class="pw-wrap"><input type="password" id="edit-pw1" placeholder="New password (min 6 chars)"><span class="pw-eye" id="pw-eye-p1"></span></div>
          <div class="pw-wrap" style="margin-top:10px;"><input type="password" id="edit-pw2" placeholder="Confirm new password"><span class="pw-eye" id="pw-eye-p2"></span></div>
          <button type="button" class="btn" id="save-pw-btn" style="margin-top:10px;padding:10px 22px;">Update Password</button>
          <div class="save-feedback" id="pw-feedback"></div>
        </div>
      </div>
    </div>`;

  document.getElementById("pw-eye-p1").addEventListener("click", function(){ const f=document.getElementById("edit-pw1"); f.type=f.type==="password"?"text":"password"; });
  document.getElementById("pw-eye-p2").addEventListener("click", function(){ const f=document.getElementById("edit-pw2"); f.type=f.type==="password"?"text":"password"; });

  document.getElementById("save-name-btn").addEventListener("click", async function(){
    const newName = document.getElementById("edit-name").value.trim();
    const fb = document.getElementById("name-feedback");
    if (!newName) { fb.textContent="Name cannot be empty."; fb.className="save-feedback error-feedback"; return; }
    try {
      await updateProfile(user.id, { name: newName });
      user.name = newName; localStorage.setItem("kts_user", JSON.stringify(user));
      fb.textContent="✔ Name updated!"; fb.className="save-feedback";
      document.querySelector(".profile-name").textContent = newName;
    } catch(e) { fb.textContent=e.message; fb.className="save-feedback error-feedback"; }
  });

  document.getElementById("save-pw-btn").addEventListener("click", async function(){
    const pw1 = document.getElementById("edit-pw1").value;
    const pw2 = document.getElementById("edit-pw2").value;
    const fb  = document.getElementById("pw-feedback");
    if (!pw1) { fb.textContent="Enter a new password."; fb.className="save-feedback error-feedback"; return; }
    if (pw1.length<6) { fb.textContent="Minimum 6 characters."; fb.className="save-feedback error-feedback"; return; }
    if (pw1!==pw2) { fb.textContent="Passwords do not match."; fb.className="save-feedback error-feedback"; return; }
    try {
      await updatePassword(pw1);
      document.getElementById("edit-pw1").value=""; document.getElementById("edit-pw2").value="";
      fb.textContent="✔ Password updated!"; fb.className="save-feedback";
    } catch(e) { fb.textContent=e.message; fb.className="save-feedback error-feedback"; }
  });

  document.getElementById("avatar-edit-btn").addEventListener("click", function(){ document.getElementById("avatar-file").click(); });
  document.getElementById("avatar-file").addEventListener("change", async function(){
    const file = this.files[0]; if (!file) return;
    try {
      const url = await uploadAvatar(file, user.id);
      await updateProfile(user.id, { avatar_url: url });
      user.avatar_url = url; localStorage.setItem("kts_user", JSON.stringify(user));
      document.getElementById("avatar-circle").innerHTML = `<img src="${url}" alt="Avatar">`;
      showToast("Avatar updated!");
    } catch(e) { showToast(e.message, "error"); }
  });

  document.getElementById("logout-btn").addEventListener("click", async function(){
    try { await authLogout(); } catch(e) {}
    localStorage.removeItem("kts_user");
    window.location.href = "index.html";
  });
}

/* =============================================================
   MESSAGES
   ============================================================= */
async function loadMessages(isSeller = false) {
  const body = document.getElementById("messages-body");
  if (!body) return;
  const user = getCurrentUser();
  if (!user) { body.innerHTML = `<div style="text-align:center;padding:60px;"><a href="login.html" class="btn">Log In</a></div>`; return; }

  const role       = isSeller ? "seller" : "buyer";
  const identifier = isSeller ? user.name : user.email;

  try {
    const convos = await getConversations(role, identifier);
    if (!convos.length) {
      body.innerHTML = `<div style="text-align:center;padding:60px;color:#606060;"><div style="font-size:48px;margin-bottom:16px;">✉️</div><div style="font-weight:700;margin-bottom:8px;">No messages yet</div><div>${isSeller?"Buyers will appear here when they message you.":"Start a conversation from any product page."}</div></div>`;
      return;
    }

    body.innerHTML = convos.map(c => `
      <div class="conversation-row ${c.unread>0?"unread":""}" data-buyer="${c.buyerEmail}" data-seller="${c.sellerName}">
        <div class="conv-avatar" style="${isSeller?"background:#ffd600;color:#000":""}">${isSeller?c.buyerEmail.charAt(0).toUpperCase():c.sellerName.charAt(0).toUpperCase()}</div>
        <div class="conv-info">
          <div class="conv-name">${isSeller?c.buyerEmail:c.sellerName}</div>
          <div class="conv-preview">${c.lastMessage||"No messages yet"}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
          <span class="conv-date">${new Date(c.lastDate).toLocaleDateString("en-ZA",{day:"numeric",month:"short"})}</span>
          ${c.unread>0?`<span class="conv-unread-dot"></span>`:""}
        </div>
      </div>`).join("");

    body.querySelectorAll(".conversation-row").forEach(row => {
      row.addEventListener("click", function() {
        openConversation(this.dataset.buyer, this.dataset.seller, role, user);
      });
    });
  } catch(err) {
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load messages.</div>`;
  }
}

async function openConversation(buyerEmail, sellerName, viewerRole, user) {
  const body = document.getElementById("messages-body");
  await markMessagesRead(buyerEmail, sellerName, viewerRole);

  try {
    const msgs = await getMessages(buyerEmail, sellerName);
    body.innerHTML = `
      <div class="conv-header">
        <button class="conv-back-btn" id="back-btn">← Back</button>
        <div class="conv-avatar" style="${viewerRole==="seller"?"background:#ffd600;color:#000":""}">
          ${viewerRole==="seller"?buyerEmail.charAt(0).toUpperCase():sellerName.charAt(0).toUpperCase()}
        </div>
        <div><div style="font-size:15px;font-weight:700;color:#f0f0f0;">${viewerRole==="seller"?buyerEmail:sellerName}</div></div>
      </div>
      <div class="full-chat-msgs" id="full-msgs">${msgs.map(m => {
        const isMe = m.sender_role === viewerRole;
        return `<div class="chat-msg ${isMe?"chat-msg-me":"chat-msg-them"}"><div class="chat-bubble">${m.text}</div><div class="chat-time">${new Date(m.created_at).toLocaleTimeString("en-ZA",{hour:"2-digit",minute:"2-digit"})}</div></div>`;
      }).join("")}</div>
      <div class="full-chat-input-row">
        <input type="text" class="full-chat-input" id="reply-input" placeholder="Type a message…">
        <button class="btn" id="reply-btn" style="padding:12px 20px;font-size:14px;">Send</button>
      </div>`;

    const msgsEl = document.getElementById("full-msgs");
    msgsEl.scrollTop = msgsEl.scrollHeight;

    document.getElementById("back-btn").addEventListener("click", function(){ loadMessages(viewerRole==="seller"); });

    const send = async () => {
      const text = document.getElementById("reply-input")?.value.trim();
      if (!text) return;
      try {
        await sendMessage(buyerEmail, sellerName, viewerRole, text);
        document.getElementById("reply-input").value = "";
        await openConversation(buyerEmail, sellerName, viewerRole, user);
      } catch(e) { showToast(e.message, "error"); }
    };
    document.getElementById("reply-btn").addEventListener("click", send);
    document.getElementById("reply-input").addEventListener("keydown", e => { if(e.key==="Enter") send(); });
  } catch(err) {
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#ff1744;">Failed to load conversation.</div>`;
  }
}

/* =============================================================
   PAGE ROUTER. auto-detect and load correct function
   ============================================================= */
document.addEventListener("DOMContentLoaded", async function() {
  /* Refresh auth state */
  await refreshUser().catch(() => {});

  const page = location.pathname.split("/").pop() || "index.html";

  /* Page-specific loaders */
  if (page === "portfolio.html")      await loadShop();
  if (page === "cart.html")           await loadCart();
  /* checkout.html handles itself via window.onload — skip */
  // if (page === "checkout.html") await loadCheckout();
  if (page === "product.html")        await loadProductPage();
  if (page === "orders.html")         await loadOrders();
  if (page === "manage-orders.html")  await loadManageOrders();
  if (page === "analytics.html")      await loadAnalytics();
  if (page === "earnings.html")       await loadEarnings();
  if (page === "notifications.html")  await loadNotifications();
  if (page === "wishlist.html")       await loadWishlist();
  if (page === "profile.html")        await loadProfile();
  if (page === "messages.html")       await loadMessages(false);
  if (page === "seller-messages.html") await loadMessages(true);
  if (page === "seller.html")         { await loadSellerDashboard(); wireSeller(); }
  if (page === "discount-codes.html") await loadDiscountCodes();
  if (page === "brand-setup.html")    await loadBrandSetup();
  if (page === "order-complete.html") loadOrderComplete();

  /* Load featured products on homepage */
  if (page === "index.html" || page === "") {
    const grid = document.getElementById("featured-products-grid");
    if (grid) {
      try {
        const products = await getProducts();
        window._ktsProducts = products;
        const featured = products.slice(0, 4);
        if (featured.length) {
          grid.innerHTML = featured.map(p => renderProductCard(p)).join("");
          grid.querySelectorAll(".add-to-cart-btn").forEach(btn => {
            btn.addEventListener("click", function() { handleAddToCart(this.dataset.id, null); });
          });
        }
      } catch(e) {}
    }
  }
});


/* =============================================================
   DISCOUNT CODES
   ============================================================= */
async function loadDiscountCodes() {
  const body = document.getElementById("page-body");
  if (!body) return;
  const user = getCurrentUser();
  if (!user || (user.role !== "owner" && user.role !== "seller")) {
    body.innerHTML = `<div class="access-denied"><h3>ACCESS DENIED</h3><p style="color:#a0a0a0;margin-bottom:20px;">Only sellers and the owner can manage discount codes.</p><a href="login.html" class="btn">Log In</a></div>`;
    return;
  }

  body.innerHTML = `
    <div class="page-header"><h2>DISCOUNT CODES</h2></div>
    <div class="discount-grid">
      <div class="create-card">
        <h3>CREATE CODE</h3>
        <form id="code-form">
          <label>Code Name</label>
          <input type="text" id="code-name" placeholder="e.g. KASI20" maxlength="20" style="text-transform:uppercase;" required>
          <div class="code-preview" id="code-preview">KASI20</div>
          <label>Discount Type</label>
          <div class="type-toggle">
            <input type="radio" name="code-type" id="type-percent" value="percent" checked>
            <label for="type-percent">% Percentage Off</label>
            <input type="radio" name="code-type" id="type-shipping" value="shipping">
            <label for="type-shipping">Free Shipping</label>
          </div>
          <div id="value-wrap">
            <label for="code-value">Discount Value (%)</label>
            <input type="number" id="code-value" placeholder="e.g. 20" min="1" max="100" required>
          </div>
          <label for="code-min">Minimum Order Amount (R)</label>
          <input type="number" id="code-min" placeholder="e.g. 300 (leave 0 for none)" min="0" value="0">
          <label for="code-expiry">Expiry Date (optional)</label>
          <input type="date" id="code-expiry">
          <label for="code-limit">Usage Limit (0 = unlimited)</label>
          <input type="number" id="code-limit" placeholder="e.g. 50" min="0" value="0">
          <button type="submit" class="btn" style="width:100%;margin-top:4px;">Create Code</button>
        </form>
      </div>
      <div class="codes-card">
        <h3>YOUR CODES</h3>
        <div id="codes-list"><div class="empty-codes">Loading...</div></div>
      </div>
    </div>`;

  document.getElementById("code-name").addEventListener("input", function() {
    document.getElementById("code-preview").textContent = this.value.toUpperCase() || "PREVIEW";
  });
  document.querySelectorAll('input[name="code-type"]').forEach(r => {
    r.addEventListener("change", function() {
      document.getElementById("value-wrap").style.display = this.value === "shipping" ? "none" : "block";
    });
  });
  document.getElementById("code-form").addEventListener("submit", async function(e) {
    e.preventDefault();
    const btn  = this.querySelector("button[type=submit]");
    const type = document.querySelector('input[name="code-type"]:checked').value;
    const name = document.getElementById("code-name").value.trim().toUpperCase();
    btn.disabled = true; btn.textContent = "Creating...";
    try {
      const existing = await getDiscountCodes();
      if (existing.some(c => c.code === name)) { showToast("Code already exists.", "error"); btn.disabled=false; btn.textContent="Create Code"; return; }
      await addDiscountCode({ code: name, type, value: type==="shipping"?0:parseFloat(document.getElementById("code-value").value)||0, minOrder: parseFloat(document.getElementById("code-min").value)||0, expiryDate: document.getElementById("code-expiry").value||null, usageLimit: parseInt(document.getElementById("code-limit").value)||0, createdBy: user.name });
      this.reset();
      document.getElementById("code-preview").textContent = "PREVIEW";
      document.getElementById("value-wrap").style.display = "block";
      showToast(`Code "${name}" created!`, "success");
      await _renderCodes(user);
    } catch(err) { showToast("Failed: " + err.message, "error"); }
    btn.disabled=false; btn.textContent="Create Code";
  });
  await _renderCodes(user);
}

async function _renderCodes(user) {
  const container = document.getElementById("codes-list");
  if (!container) return;
  try {
    const codes = await getDiscountCodes(user.role !== "owner" ? user.name : null);
    if (!codes.length) { container.innerHTML = `<div class="empty-codes">No discount codes yet. Create your first one!</div>`; return; }
    container.innerHTML = codes.map(code => {
      const expired = code.expiry_date && new Date(code.expiry_date) < new Date();
      const maxed   = code.usage_limit > 0 && code.usage_count >= code.usage_limit;
      const sCls = !code.active?"status-inactive":expired?"status-expired":maxed?"status-maxed":"status-active";
      const sLbl = !code.active?"Inactive":expired?"Expired":maxed?"Limit Reached":"Active";
      const meta = [
        code.min_order>0?`Min: R${code.min_order}`:"",
        code.expiry_date?`Expires: ${new Date(code.expiry_date).toLocaleDateString("en-ZA")}`:"",
        code.usage_limit>0?`${code.usage_count}/${code.usage_limit} used`:"",
        user.role==="owner"?`By: ${code.created_by}`:""
      ].filter(Boolean).join(" · ");
      return `<div class="code-row" id="cr-${code.id}">
        <div class="code-pill">${code.code}</div>
        <div class="code-details"><div class="code-type-label">${code.type==="percent"?code.value+"% OFF":"FREE SHIPPING"}</div>${meta?`<div class="code-meta">${meta}</div>`:""}</div>
        <div class="code-stats"><div class="uses-num">${code.usage_count}</div><div class="uses-label">uses</div></div>
        <span class="code-status ${sCls}">${sLbl}</span>
        <button class="code-toggle-btn" onclick="window._toggleCode('${code.id}',${code.active})">${code.active?"Disable":"Enable"}</button>
        <button class="code-delete-btn" onclick="window._deleteCode('${code.id}')">Delete</button>
      </div>`;
    }).join("");
  } catch(err) { container.innerHTML = `<div class="empty-codes" style="color:#ff1744;">Failed to load: ${err.message}</div>`; }
}

window._toggleCode = async function(id, active) {
  try { await toggleDiscountCode(id, !active); await _renderCodes(getCurrentUser()); } catch(e) { showToast(e.message,"error"); }
};
window._deleteCode = async function(id) {
  if (!confirm("Delete this code permanently?")) return;
  try { await deleteDiscountCode(id); document.getElementById("cr-"+id)?.remove(); showToast("Deleted.","success"); } catch(e) { showToast(e.message,"error"); }
};

/* =============================================================
   BRAND SETUP
   ============================================================= */
async function loadBrandSetup() {
  const body = document.getElementById("page-body");
  if (!body) return;
  const user = getCurrentUser();
  if (!user || (user.role !== "seller" && user.role !== "owner")) {
    body.innerHTML = `<div class="access-denied"><h3>Sellers Only</h3><p>You must be logged in as a seller to set up a brand profile.</p><a href="login.html" class="btn">Log In</a></div>`;
    return;
  }
  /* Delegate to the inline script already in brand-setup.html */
  if (typeof window._loadBrandSetupForm === "function") window._loadBrandSetupForm(user);
}

function loadOrderComplete() {
  const ref = localStorage.getItem("lastOrderRef") || " ";
  document.querySelectorAll(".order-ref-display").forEach(el => el.textContent = ref);
}

function wireSeller() {
  const form = document.getElementById("addProductForm");
  if (form) form.addEventListener("submit", handleAddProduct);
}

/* =============================================================
   BRAND SETUP. wire banking details save
   ============================================================= */
async function loadBrandSetup() {
  const user = getCurrentUser();
  if (!user) return;
  /* Pre-fill banking */
  try {
    const sp = await getSellerProfile(user.id);
    if (sp) {
      const _s = (id, val) => { const el = document.getElementById(id); if(el && val) el.value = val; };
      _s("bankName",          sp.bank_name);
      _s("bankAccountName",   sp.account_name);
      _s("bankAccountNumber", sp.account_number);
      _s("bankAccountType",   sp.account_type);
      _s("bankBranchCode",    sp.branch_code);
    }
  } catch(e) {}
}

/* =============================================================
   PORTFOLIO PAGE. missing functions
   ============================================================= */

/* ── Local wishlist helpers (localStorage-backed) ── */
/* isWishlisted() removed — use async version from db.js */

function handleHeart(btn, pid, source) {
  try {
    var list = JSON.parse(localStorage.getItem("kts_wishlist") || "[]");
    var idx  = list.findIndex(function(i) { return String(i.id) === String(pid); });
    if (idx > -1) {
      list.splice(idx, 1);
      btn.textContent = "♡";
      btn.classList.remove("hearted");
      showToast && showToast("Removed from wishlist.", "info");
    } else {
      list.push({ id: pid, source: source || "static" });
      btn.textContent = "♥";
      btn.classList.add("hearted");
      showToast && showToast("Saved to wishlist!", "success");
    }
    localStorage.setItem("kts_wishlist", JSON.stringify(list));
    refreshWishlistBadge && refreshWishlistBadge();
  } catch(e) {}
}

/* ── Star rating helpers (localStorage-backed) ── */
function getReviews(productId) {
  try {
    return JSON.parse(localStorage.getItem("kts_reviews_" + productId) || "[]");
  } catch(e) { return []; }
}

function getAverageRating(productId) {
  var reviews = getReviews(productId);
  if (!reviews.length) return 0;
  var sum = reviews.reduce(function(a, r) { return a + (r.rating || 0); }, 0);
  return sum / reviews.length;
}

function renderStars(avg, size) {
  var full  = Math.floor(avg);
  var half  = avg - full >= 0.5 ? 1 : 0;
  var empty = 5 - full - half;
  var s     = size === "sm" ? "font-size:13px;" : "font-size:18px;";
  var html  = "<span style=\"" + s + "color:#ffd600;\">";
  for (var i = 0; i < full;  i++) html += "★";
  if (half)                        html += "½";
  for (var j = 0; j < empty; j++) html += "☆";
  html += "</span>";
  return html;
}

/* ── Tag seller products with brand filter ── */
function tagSellerProductsWithBrand() {
  var grid = document.getElementById("seller-products-shop");
  if (!grid) return;
  var cards = grid.querySelectorAll(".product-card");
  cards.forEach(function(card) {
    // data-brand is already set by renderProductCard from seller_name.
    // Only fall back to "seller" if it's truly missing or empty.
    if (!card.dataset.brand) card.dataset.brand = "seller";
  });
}

/* ── Compare tray ── */
var _compareList = [];

function addToCompare(id, source) {
  var key = source + "_" + id;
  if (_compareList.indexOf(key) > -1) {
    showToast && showToast("Already in compare list.", "info");
    return;
  }
  if (_compareList.length >= 3) {
    showToast && showToast("You can compare up to 3 items.", "info");
    return;
  }
  _compareList.push(key);
  updateCompareTray();
  showToast && showToast("Added to compare!", "success");
}

function updateCompareTray() {
  var tray = document.getElementById("compare-tray");
  if (!tray) return;
  if (_compareList.length === 0) {
    tray.style.display = "none";
    return;
  }
  tray.style.display = "flex";
  tray.innerHTML = "<strong style='color:#f0f0f0;margin-right:12px;'>Compare (" + _compareList.length + ")</strong>"
    + "<button onclick=\"_compareList=[];updateCompareTray();\" style='margin-right:8px;padding:4px 10px;background:#333;color:#f0f0f0;border:none;border-radius:4px;cursor:pointer;'>Clear</button>"
    + (_compareList.length >= 2
      ? "<button onclick=\"window.location.href='compare.html'\" style='padding:4px 12px;background:#2979ff;color:#fff;border:none;border-radius:4px;cursor:pointer;'>Compare Now</button>"
      : "<span style='font-size:12px;color:#aaa;'>Add " + (2 - _compareList.length) + " more to compare</span>");
}

function initCompareTray() {
  if (!document.getElementById("compare-tray")) {
    var tray = document.createElement("div");
    tray.id = "compare-tray";
    tray.style.cssText = "display:none;position:fixed;bottom:70px;left:50%;transform:translateX(-50%);"
      + "background:#1a1a1a;border:1px solid #2a2a2a;border-radius:8px;padding:10px 16px;"
      + "align-items:center;gap:8px;z-index:999;box-shadow:0 4px 20px rgba(0,0,0,0.5);";
    document.body.appendChild(tray);
  }
  updateCompareTray();
}

function updateCompareButtons() {
  document.querySelectorAll(".compare-btn").forEach(function(btn) {
    var key = (btn.dataset.source || "static") + "_" + btn.dataset.id;
    btn.textContent = _compareList.indexOf(key) > -1 ? "✓ Added" : "+ Compare";
    btn.style.opacity = _compareList.indexOf(key) > -1 ? "0.6" : "1";
  });
}

/* ── Filter engine (sort, category, price range, search) ── */
function initFilterEngine() {
  var searchEl  = document.getElementById("search");
  var sortEl    = document.getElementById("sort-select");
  var brandEl   = document.getElementById("brand-filter");
  var minPriceEl = document.getElementById("min-price");
  var maxPriceEl = document.getElementById("max-price");
  var labelEl   = document.getElementById("price-range-label");
  var filterBtns = document.querySelectorAll(".filters button[data-filter]");

  if (!searchEl && !sortEl) return; // not on shop page

  var activeCategory = "all";

  function getMinMax() {
    var mn = parseInt((minPriceEl || {}).value || 0);
    var mx = parseInt((maxPriceEl || {}).value || 5000);
    if (mn > mx) { var t = mn; mn = mx; mx = t; }
    return { mn: mn, mx: mx };
  }

  function applyFilters() {
    var query    = searchEl ? searchEl.value.toLowerCase().trim() : "";
    var sortVal  = sortEl ? sortEl.value : "default";
    var brandVal = brandEl ? brandEl.value : "all";
    var mm       = getMinMax();

    /* Update label */
    if (labelEl) labelEl.textContent = "R" + mm.mn + ". " + (mm.mx >= 5000 ? "Any" : "R" + mm.mx);

    var allCards = Array.from(document.querySelectorAll("#product-grid .product-card, #seller-products-shop .product-card"));

    allCards.forEach(function(card) {
      var category = (card.dataset.category || "other").toLowerCase();
      var price    = parseFloat(card.dataset.price || 0);
      var brand    = (card.dataset.brand || "").toLowerCase();
      var text     = card.innerText.toLowerCase();

      var catOk    = activeCategory === "all" || category === activeCategory;
      var priceOk  = price >= mm.mn && (mm.mx >= 5000 || price <= mm.mx);
      var searchOk = !query || text.includes(query);
      var brandOk  = brandVal === "all" || brand === brandVal.toLowerCase();

      card.style.display = (catOk && priceOk && searchOk && brandOk) ? "" : "none";
    });

    /* Sort visible cards in #product-grid */
    var grid = document.getElementById("product-grid");
    if (grid && sortVal !== "default") {
      var cards = Array.from(grid.querySelectorAll(".product-card")).filter(function(c) { return c.style.display !== "none"; });
      cards.sort(function(a, b) {
        if (sortVal === "price-asc")  return parseFloat(a.dataset.price||0) - parseFloat(b.dataset.price||0);
        if (sortVal === "price-desc") return parseFloat(b.dataset.price||0) - parseFloat(a.dataset.price||0);
        if (sortVal === "rating")     return parseFloat(b.dataset.rating||0) - parseFloat(a.dataset.rating||0);
        return 0;
      });
      cards.forEach(function(c) { grid.appendChild(c); });
    }

    updateActiveTagsRow(query, activeCategory, mm, brandVal);
  }

  function updateActiveTagsRow(query, cat, mm, brand) {
    var row = document.getElementById("active-tags");
    if (!row) return;
    var tags = [];
    if (cat !== "all")   tags.push({ label: "Category: " + cat, clear: function() { activeCategory = "all"; filterBtns.forEach(function(b) { b.classList.toggle("active", b.dataset.filter === "all"); }); applyFilters(); }});
    if (query)           tags.push({ label: "Search: " + query, clear: function() { searchEl.value = ""; applyFilters(); }});
    if (mm.mn > 0)       tags.push({ label: "Min: R" + mm.mn, clear: function() { minPriceEl.value = 0; applyFilters(); }});
    if (mm.mx < 5000)    tags.push({ label: "Max: R" + mm.mx, clear: function() { maxPriceEl.value = 5000; applyFilters(); }});
    if (brand !== "all") tags.push({ label: "Brand: " + brand, clear: function() { brandEl.value = "all"; applyFilters(); }});

    row.innerHTML = tags.map(function(t, i) {
      return "<span class='filter-tag' data-tag='" + i + "' style='display:inline-flex;align-items:center;gap:4px;background:#1e1e1e;border:1px solid #333;border-radius:20px;padding:3px 10px;font-size:12px;color:#f0f0f0;cursor:pointer;margin:2px;'>"
        + t.label + " <span style='color:#aaa;font-size:14px;'>×</span></span>";
    }).join("");

    row.querySelectorAll(".filter-tag").forEach(function(el, i) {
      el.addEventListener("click", function() { tags[i].clear(); });
    });
  }

  /* Wire events */
  if (searchEl)  searchEl.addEventListener("input",  applyFilters);
  if (sortEl)    sortEl.addEventListener("change",   applyFilters);
  if (brandEl)   brandEl.addEventListener("change",  applyFilters);
  if (minPriceEl) minPriceEl.addEventListener("input", applyFilters);
  if (maxPriceEl) maxPriceEl.addEventListener("input", applyFilters);

  filterBtns.forEach(function(btn) {
    btn.addEventListener("click", function() {
      activeCategory = this.dataset.filter;
      filterBtns.forEach(function(b) { b.classList.toggle("active", b.dataset.filter === activeCategory); });
      applyFilters();
    });
  });

  /* Populate brand dropdown from visible products */
  setTimeout(function() {
    var brands = new Set();
    document.querySelectorAll(".product-card[data-brand]").forEach(function(c) {
      if (c.dataset.brand) brands.add(c.dataset.brand);
    });
    if (brandEl) {
      brands.forEach(function(b) {
        var opt = document.createElement("option");
        opt.value = b; opt.textContent = b;
        brandEl.appendChild(opt);
      });
    }
    applyFilters();
  }, 800);
}
