# KasiTaylored Studio

> A South African fashion marketplace connecting local tailors and brands with buyers.

![KasiTaylored](logo.jpeg)

## About

KasiTaylored Studio is a full-stack e-commerce platform built for the South African fashion market. It gives independent tailors and local clothing brands a digital storefront to sell their work, manage orders, and grow their business — while giving buyers a seamless shopping experience.

---

## Features

### 🛍️ Buyer Side
- Browse products, brands & tailors
- Product comparison
- Cart & checkout
- Order tracking
- Wishlist
- Messaging with sellers
- Notifications

### 🧵 Seller / Brand Side
- Seller dashboard
- Brand setup & profile
- Order management
- Sales analytics & earnings
- Discount code generation
- Seller messaging

### 🔐 Auth & Platform
- Sign up / Login / Email verification
- User profiles
- Supabase authentication & database
- EmailJS for transactional emails

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Auth & Database | [Supabase](https://supabase.com) |
| Email | [EmailJS](https://emailjs.com) |
| Hosting | Netlify (via `_redirects`) |

---

## Project Structure

```
KasiTaylored/
├── index.html           # Homepage
├── about.html           # About page
├── portfolio.html       # Shop / product listing
├── product.html         # Single product page
├── brands.html          # Browse brands
├── brand.html           # Individual brand page
├── brand-setup.html     # Seller: create/edit brand
├── seller.html          # Seller dashboard
├── analytics.html       # Sales analytics
├── earnings.html        # Earnings overview
├── manage-orders.html   # Seller order management
├── orders.html          # Buyer order history
├── order-complete.html  # Post-checkout confirmation
├── cart.html            # Shopping cart
├── checkout.html        # Checkout flow
├── wishlist.html        # Saved items
├── compare.html         # Product comparison
├── messages.html        # Buyer messages
├── seller-messages.html # Seller messages
├── notifications.html   # Notifications
├── discount-codes.html  # Discount code management
├── profile.html         # User profile
├── login.html           # Login
├── signup.html          # Sign up
├── verify-email.html    # Email verification
├── splash.html          # Splash / loading screen
├── services.html        # How it works
├── faq.html             # FAQ
├── contact.html         # Contact
├── style.css            # Global styles
├── script.js            # Main JavaScript
├── shared.js            # Shared utilities
├── db.js                # Supabase client & DB functions
├── emailjs-service.js   # Email service
├── supabase-schema.sql  # Database schema
├── supabase-functions.sql # Database functions
└── _redirects           # Netlify routing
```

---

## Getting Started

### Prerequisites
- A [Supabase](https://supabase.com) project
- A [EmailJS](https://emailjs.com) account

### Setup

1. **Clone the repo**
   ```bash
   git clone https://github.com/Neo251104/KasiTaylored.git
   cd KasiTaylored
   ```

2. **Configure Supabase**

   Open `db.js` and update your credentials:
   ```js
   const SUPABASE_URL = "your-supabase-url";
   const SUPABASE_KEY = "your-anon-key";
   ```

3. **Set up the database**

   Run `supabase-schema.sql` and `supabase-functions.sql` in your Supabase SQL editor.

4. **Open in browser**

   Open `index.html` directly, or deploy to Netlify.

### Deploy to Netlify

1. Push to GitHub
2. Connect repo on [netlify.com](https://netlify.com)
3. Deploy — the `_redirects` file handles routing automatically

---

## Author

**Neo Letswalo** — [@Neo251104](https://github.com/Neo251104)

---

## License

All rights reserved © KasiTaylored Studio
