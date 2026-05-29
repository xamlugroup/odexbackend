# ODEX Backend

> Complete REST API + WebSocket backend for **ODEX** — digital ordering platform for Senegalese restaurants.

Built with: **Node.js · TypeScript · Express · PostgreSQL · Prisma · Socket.io**

---

## 🚀 Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/your-username/odex-backend.git
cd odex-backend
npm install
```

### 2. Environment Variables

```bash
cp .env.example .env
# Fill in your values
```

### 3. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Push schema to database
npm run db:push

# Seed demo data
npm run db:seed
```

### 4. Run

```bash
# Development (hot reload)
npm run dev

# Production
npm run build && npm start
```

---

## 🚢 Deploy to Railway

### Step 1 — Create project

1. Go to [railway.app](https://railway.app) → New Project
2. **Add PostgreSQL** service first — copy the `DATABASE_URL`
3. **Add a new service** → Deploy from GitHub repo

### Step 2 — Set environment variables in Railway

Copy all variables from `.env.example` and fill them in Railway's **Variables** tab:

| Variable | Where to get it |
|---|---|
| `DATABASE_URL` | Auto-provided by Railway PostgreSQL |
| `JWT_SECRET` | Generate: `openssl rand -base64 64` |
| `JWT_REFRESH_SECRET` | Generate: `openssl rand -base64 64` |
| `SMTP_USER` | Your Gmail address |
| `SMTP_PASS` | Gmail → App Passwords |
| `TWILIO_ACCOUNT_SID` | [twilio.com/console](https://console.twilio.com) |
| `TWILIO_AUTH_TOKEN` | Twilio console |
| `TWILIO_PHONE_NUMBER` | Twilio phone number |
| `FRONTEND_URL` | `https://www.odex.click` |

### Step 3 — Deploy

Railway will auto-detect `railway.toml` and:
1. Install dependencies
2. Generate Prisma client
3. Build TypeScript
4. Run DB migrations
5. Start server

---

## 📡 API Reference

**Base URL:** `https://your-backend.railway.app/api/v1`

### Authentication

All protected routes require: `Authorization: Bearer <access_token>`

---

### 🔐 Auth Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/auth/register/email` | Register with email + password | ❌ |
| POST | `/auth/register/phone` | Register with phone (Senegal) | ❌ |
| POST | `/auth/verify/email` | Verify email OTP | ❌ |
| POST | `/auth/verify/phone` | Verify phone OTP | ❌ |
| POST | `/auth/login/email` | Login with email + password | ❌ |
| POST | `/auth/login/phone` | Request phone OTP for login | ❌ |
| POST | `/auth/login/email/otp` | Request email OTP for login | ❌ |
| POST | `/auth/forgot-password` | Request password reset OTP | ❌ |
| POST | `/auth/reset-password` | Reset password with OTP | ❌ |
| POST | `/auth/refresh` | Refresh access token | ❌ |
| POST | `/auth/logout` | Logout (revoke refresh token) | ❌ |
| GET | `/auth/me` | Get current user profile | ✅ |

#### Register with Email
```json
POST /auth/register/email
{
  "email": "owner@restaurant.sn",
  "password": "SecurePass1",
  "firstName": "Ndeye",
  "lastName": "Diallo"
}
```

#### Verify Email OTP
```json
POST /auth/verify/email
{
  "email": "owner@restaurant.sn",
  "code": "123456",
  "type": "EMAIL_VERIFICATION"
}
```

#### Register with Phone
```json
POST /auth/register/phone
{
  "phone": "771234567",
  "firstName": "Moussa",
  "lastName": "Ba"
}
```

---

### 🍽️ Restaurant Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/restaurants` | Create restaurant | ✅ Owner |
| GET | `/restaurants/my` | Get my restaurants | ✅ |
| GET | `/restaurants/menu/:slug` | Public menu by slug | ❌ |
| GET | `/restaurants/scan/:slug/:qrToken` | Scan QR → get table + menu | ❌ |
| GET | `/restaurants/:id` | Get restaurant | ✅ |
| PUT | `/restaurants/:id` | Update restaurant | ✅ |
| PATCH | `/restaurants/:id/toggle-status` | Open/close restaurant | ✅ |
| GET | `/restaurants/:id/dashboard` | Dashboard stats | ✅ |
| GET | `/restaurants/:id/analytics` | Sales analytics | ✅ |

---

### 🪑 Table Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/restaurants/:id/tables` | Create table + generate QR |
| GET | `/restaurants/:id/tables` | List all tables with status |
| PUT | `/restaurants/:id/tables/:tableId` | Update table |
| POST | `/restaurants/:id/tables/:tableId/regenerate-qr` | New QR code |
| DELETE | `/restaurants/:id/tables/:tableId` | Deactivate table |

---

### 📋 Menu Endpoints

**Categories:**
| Method | Endpoint | Description |
|---|---|---|
| POST | `/restaurants/:id/categories` | Create category |
| GET | `/restaurants/:id/categories` | List categories |
| PUT | `/restaurants/:id/categories/:catId` | Update category |
| DELETE | `/restaurants/:id/categories/:catId` | Delete category |

**Items:**
| Method | Endpoint | Description |
|---|---|---|
| POST | `/restaurants/:id/items` | Create menu item |
| GET | `/restaurants/:id/items` | List items (filter by `?categoryId=&status=`) |
| PUT | `/restaurants/:id/items/:itemId` | Update item |
| PATCH | `/restaurants/:id/items/:itemId/toggle` | Toggle available/unavailable |
| DELETE | `/restaurants/:id/items/:itemId` | Delete item |

---

### 📦 Order Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/restaurants/orders` | Place order (customer) | ❌ |
| GET | `/restaurants/orders/:orderId/track` | Track order status | ❌ |
| GET | `/restaurants/:id/orders` | List restaurant orders | ✅ |
| GET | `/restaurants/:id/orders/live` | Live kitchen view | ✅ |
| PATCH | `/restaurants/:id/orders/:orderId/status` | Update status | ✅ |

#### Place Order (Customer)
```json
POST /restaurants/orders
{
  "restaurantId": "uuid",
  "tableQrToken": "token-from-qr-scan",
  "customerName": "Amadou",
  "customerPhone": "771234567",
  "items": [
    { "menuItemId": "uuid", "quantity": 2 },
    { "menuItemId": "uuid", "quantity": 1, "notes": "Sans piment" }
  ],
  "paymentMethod": "CASH",
  "notes": "Allergique aux noix"
}
```

#### Update Order Status
```json
PATCH /restaurants/:id/orders/:orderId/status
{
  "status": "CONFIRMED",
  "estimatedTime": 20
}
```
Status flow: `PENDING → CONFIRMED → PREPARING → READY → DELIVERED → PAID`

---

### 👥 Staff Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/restaurants/:id/staff` | Add staff member |
| GET | `/restaurants/:id/staff` | List staff |
| PATCH | `/restaurants/:id/staff/:staffId/role` | Update role |
| DELETE | `/restaurants/:id/staff/:staffId` | Remove staff |

---

## ⚡ Real-time (Socket.io)

Connect to: `wss://your-backend.railway.app`

```javascript
const socket = io('https://your-backend.railway.app', {
  auth: { token: 'your_access_token' }  // optional for staff
});

// Restaurant staff: listen for new orders
socket.emit('join_restaurant', restaurantId);
socket.on('new_order', (data) => { /* show notification */ });
socket.on('order_updated', (data) => { /* update order list */ });

// Customer: track order
socket.emit('track_order', orderId);
socket.on('order_status_changed', ({ status, estimatedTime }) => {
  /* update UI */
});
```

### Events emitted by server:
| Event | Room | Payload |
|---|---|---|
| `new_order` | `restaurant:{id}` | Full order object |
| `order_updated` | `restaurant:{id}` | `{ orderId, status, order }` |
| `order_status_changed` | `order:{id}` | `{ status, estimatedTime }` |

---

## 🗄️ Database Schema

Key models: `User · UserProfile · RefreshToken · Otp · Restaurant · Table · MenuCategory · MenuItem · Order · OrderItem · Payment · StaffMember · Analytics`

---

## 📁 Project Structure

```
src/
├── config/         # DB, Socket.io, env config
├── controllers/    # Route handlers
├── middleware/     # Auth, validation, rate limit, error
├── models/         # (Prisma handles models)
├── routes/         # Express routers
├── services/       # Email, SMS, OTP, QR services
├── utils/          # JWT, logger, helpers, response
└── validators/     # Zod schemas
prisma/
├── schema.prisma   # Database schema
└── seed.ts         # Demo data
```

---

## 🔒 Security Features

- JWT access tokens (15min) + refresh tokens (7d) with rotation
- OTP rate limiting (5/hour per email/phone)
- bcrypt password hashing (12 rounds)
- Helmet.js security headers
- CORS restricted to frontend domain
- Input validation with Zod on every route
- Prisma prevents SQL injection by design

---

## 🌍 Senegal-Specific

- Phone numbers auto-normalized to `+221` format
- Currency in **FCFA** (XOF), stored as integers
- Default city: **Dakar**
- Email templates in **French**
- SMS messages in French
- Wolof name fields on menu items/categories
