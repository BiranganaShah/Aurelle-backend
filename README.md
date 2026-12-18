<div align="center">

# AURELLE: Backend API

**REST API for AURELLE, a full-stack online fashion store.**
Authentication, catalogue, cart, Stripe payments, coupons, newsletter and a complete admin API.

![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)
![Stripe](https://img.shields.io/badge/Payments-Stripe-635BFF?logo=stripe&logoColor=white)
![Cloudinary](https://img.shields.io/badge/Media-Cloudinary-3448C5?logo=cloudinary&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

</div>

> **Topics:** `ecommerce` `fashion-store` `rest-api` `nodejs` `express` `mongodb` `mongoose` `jwt` `stripe` `cloudinary` `nodemailer` `zod` `otp` `coupons` `admin-dashboard`

The matching website and admin panel live in the **AURELLE Frontend** repository.

---

## Table of Contents

1. [Features](#features)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
4. [Getting Started](#getting-started)
5. [Environment Variables](#environment-variables)
6. [Testing Payments](#testing-payments)
7. [Create the First Admin](#create-the-first-admin)
8. [API Reference](#api-reference)
9. [Project Structure](#project-structure)
10. [Security](#security)
11. [Deployment Checklist](#deployment-checklist)
12. [Troubleshooting](#troubleshooting)
13. [License](#license)

---

## Features

| Area | What it does |
| --- | --- |
| **Authentication** | Register with email verification, login with access and refresh tokens, logout, change password |
| **Password reset (OTP)** | 6 digit code sent by email, expires in 10 minutes, 5 wrong tries allowed, resend after 60 seconds, single use |
| **Catalogue** | Products with colour and size variants, per-variant stock, several photos, categories, search and sort |
| **Cart and wishlist** | Per-customer cart with variant stock checks, wishlist |
| **Orders and payments** | Online card payment with Stripe, order status flow (Placed, Confirmed, Processing, Shipped, Out for delivery, Delivered), status emails, tracking number |
| **Cancel and refund** | Customer can cancel while the order is Placed or Confirmed, paid orders are refunded automatically |
| **Shipping** | Delivery charge and estimated days by country, postal code check |
| **Coupons** | Percent or fixed discount, start and end date, usage limit, one use per customer, minimum order, selected products only, subscribers only |
| **Newsletter** | Subscribe, welcome email with a coupon, unsubscribe link, admin can email a coupon to all subscribers |
| **Reviews** | Only customers who bought the product, up to 3 photos, rating summary, admin can hide a review |
| **Support** | Customers send help messages, admin replies by email |
| **Website content** | Admin controls the home page hero banners (with dates and coupon) and the "Our Story" popup (photo or video) |
| **Admin API** | Dashboard statistics, orders, customers, products, categories, bulk discounts, reviews, coupons, subscribers, CSV reports |

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 20.19+ |
| Framework | Express 5 |
| Database | MongoDB with Mongoose 9 |
| Authentication | JSON Web Tokens (Bearer token), bcrypt |
| Validation | Zod 4 |
| Payments | Stripe |
| File storage | Cloudinary (images and video), Multer (upload handling) |
| Email | Nodemailer with Pug templates |
| Tooling | Nodemon, dotenv |

## Architecture

Every request follows the same path, so each file has one job:

```
Request  ->  routes  ->  middleware  ->  controller  ->  service  ->  model (MongoDB)
                         (login, role,     (read the       (business     (data)
                          upload)           request)        rules)
```

- **routes** list the URLs and who may call them.
- **controller** reads the request, validates it with Zod and sends the answer.
- **service** holds the real logic (stock, coupons, refunds, emails).
- **models** describe the MongoDB collections.

## Getting Started

### Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | 20.19 or newer |
| Yarn | 1.x |
| MongoDB | Local install or a free MongoDB Atlas cluster |
| Accounts | Stripe, Cloudinary, an SMTP email service (Mailtrap for testing) |

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/BiranganaShah/Aurelle-backend.git
cd Aurelle-backend

# 2. Install the packages
yarn install

# 3. Create the .env file (see the table below)

# 4. Start the server with auto reload
yarn dev
```

The API runs on **http://localhost:4000**. Open **http://localhost:4000/health** to check that it is alive.

### Scripts

| Command | Description |
| --- | --- |
| `yarn dev` | Start the server with Nodemon (restarts when a file changes) |
| `yarn start` | Start the server for production (`node src/index.js`) |

## Environment Variables

Create a file named `.env` in the project root.

| Variable | Required | Description | Example |
| --- | :---: | --- | --- |
| `PORT` | No | Port of the server | `4000` |
| `DB_URL` | Yes | MongoDB connection string | `mongodb://127.0.0.1:27017/aurelle` |
| `JWT_ACCESS_SECRET_KEY` | Yes | Secret for access tokens | long random text |
| `JWT_REFRESH_SECRET_KEY` | Yes | Secret for refresh tokens | long random text |
| `JWT_VERIFICATION_SECRET_KEY` | Yes | Secret for email verification and password reset tokens | long random text |
| `ACCESS_TOKEN_EXPIRE` | Yes | Life of an access token | `15m` |
| `REFRESH_TOKEN_EXPIRE` | Yes | Life of a refresh token | `7d` |
| `VERIFICATION_TOKEN_EXPIRE` | Yes | Life of an email verification token | `1d` |
| `FRONTEND_URL` | Yes | Address of the website | `http://localhost:5173` |
| `FRONTEND_VERIFY_URL` | Yes | Page that verifies the email | `http://localhost:5173/verify-email` |
| `MAILTRAP_USER_ID` | Yes | SMTP user | |
| `MAILTRAP_PASSWORD` | Yes | SMTP password | |
| `CLOUDINARY_CLOUD_NAME` | Yes | Cloudinary cloud name | |
| `CLOUDINARY_API_KEY` | Yes | Cloudinary API key | |
| `CLOUDINARY_API_SECRET` | Yes | Cloudinary API secret | |
| `STRIPE_SECRET_KEY` | Yes | Stripe secret key | `sk_test_...` |

> Generate a strong secret with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
>
> **Never commit the real `.env` file.** It is already listed in `.gitignore`.

## Testing Payments

While `STRIPE_SECRET_KEY` starts with `sk_test_`, no real money moves. Use these cards on the Stripe payment page, with any future expiry date, any CVC and any ZIP:

| Result | Card number |
| --- | --- |
| Payment succeeds | `4242 4242 4242 4242` |
| Card is declined | `4000 0000 0000 0002` |
| 3D Secure asks for a code | `4000 0025 0000 3155` |

Test payments and refunds are visible in the Stripe dashboard with **Test mode** switched on. No webhook is needed: the order is confirmed when the customer comes back from Stripe, when they open My Orders, or when the admin presses **Check payment**.

> Stripe does not offer accounts to businesses registered in every country. Check [Stripe's supported countries](https://stripe.com/global) before you plan to take real payments.

## Create the First Admin

New accounts are always customers. To create an admin, register on the website, verify the email, then run this in MongoDB (shell or Compass):

```js
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "ADMIN" } })
```

Log in again. The `/dashboard` area of the website is now available.

## API Reference

Base URL: `http://localhost:4000/api`

**Access levels:** `Public` = anyone, `User` = logged in, `Admin` = logged in with the ADMIN role.

<details>
<summary><b>Authentication</b> <code>/auth</code></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create an account and send the verification email |
| POST | `/auth/verify-email` | Public | Verify the email with the token from the email |
| POST | `/auth/login` | Public | Log in, returns access and refresh tokens |
| POST | `/auth/refresh` | Public | Get a new access token with the refresh token |
| POST | `/auth/logout` | User | Log out and revoke the refresh token |
| GET | `/auth/me` | User | Current user |
| PATCH | `/auth/change-password` | User | Change the password |
| POST | `/auth/forgot-password` | Public | Email a 6 digit reset code |
| POST | `/auth/verify-reset-code` | Public | Check the code, returns a short-lived reset token |
| POST | `/auth/reset-password` | Public | Set the new password with the reset token |

</details>

<details>
<summary><b>Catalogue</b> <code>/product</code> <code>/category</code></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/product` | Public | List active products (search and sort) |
| GET | `/product/:id` | Public | One product |
| POST | `/product` | Admin | Create a product with up to 5 photos |
| PUT | `/product/:id` | Admin | Update a product |
| DELETE | `/product/:id` | Admin | Delete a product |
| POST | `/product/:id/images` | Admin | Add photos |
| DELETE | `/product/:id/images/:imageId` | Admin | Remove a photo |
| PUT | `/product/:id/images/:imageId/main` | Admin | Make a photo the main photo |
| POST | `/product/:id/variants` | Admin | Add a colour and size variant |
| PUT | `/product/:id/variants/:variantId/stock` | Admin | Update the stock of a variant |
| DELETE | `/product/:id/variants/:variantId` | Admin | Remove a variant |
| GET | `/category` | Public | List categories |
| POST | `/category` | Admin | Create a category |

</details>

<details>
<summary><b>Cart, wishlist and orders</b> <code>/cart</code> <code>/wishlist</code> <code>/order</code></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/cart` | User | Get the cart |
| POST | `/cart` | User | Add an item |
| PATCH | `/cart/quantity` | User | Change the quantity |
| DELETE | `/cart/remove` | User | Remove an item |
| GET | `/wishlist` | User | Get the wishlist |
| POST | `/wishlist` | User | Add a product |
| DELETE | `/wishlist/:productId` | User | Remove a product |
| POST | `/order` | User | Place an order and get the Stripe payment page |
| GET | `/order/my-orders` | User | My orders |
| GET | `/order/:orderId` | User | One order |
| POST | `/order/:orderId/pay` | User | Open the Stripe page again for an unpaid order |
| POST | `/order/:orderId/verify-payment` | User | Check the payment with Stripe after returning |
| PATCH | `/order/:orderId/cancel` | User | Cancel my order (refund if paid) |
| PATCH | `/order/:orderId/status` | Admin | Update status, courier and tracking number |

</details>

<details>
<summary><b>Coupons, newsletter and website content</b> <code>/coupon</code> <code>/newsletter</code> <code>/content</code></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/coupon/validate` | User | Check a code against the cart and return the discount |
| GET | `/coupon/promo` | Public | Coupon shown in the top bar |
| GET | `/coupon/offers` | Public | Offers on selected products |
| POST | `/newsletter/subscribe` | Public | Subscribe and receive the welcome email |
| POST | `/newsletter/unsubscribe-request` | Public | Email an unsubscribe link |
| POST | `/newsletter/unsubscribe` | Public | Unsubscribe with the token |
| GET | `/content/hero` | Public | Hero banner running now (or `null`) |
| GET | `/content/stories` | Public | Stories for the "Watch our story" popup |
| GET | `/home/stats` | Public | Numbers for the home and about pages (products, customers, countries, reviews) |
| GET | `/home/reviews` | Public | Best recent reviews for the home page (`?limit=3`) |

</details>

<details>
<summary><b>Reviews and support</b> <code>/review</code> <code>/support</code></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/review` | User | Write a review with up to 3 photos |
| GET | `/review/eligibility/:productId` | User | Can I review this product |
| GET | `/review/summary/:productId` | Public | Rating summary |
| GET | `/review/:productId` | Public | Reviews of a product |
| POST | `/support` | User | Send a help message |
| GET | `/support/my-messages` | User | My messages and replies |
| GET | `/support/admin` | Admin | All messages |
| PATCH | `/support/admin/:id/reply` | Admin | Reply to a message |

</details>

<details>
<summary><b>Admin</b> <code>/admin</code> (all routes need the ADMIN role)</summary>

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/admin/stats` | Dashboard numbers, recent orders, low stock |
| GET | `/admin/orders` | All orders |
| POST | `/admin/orders/:id/check-payment` | Ask Stripe if the customer paid |
| DELETE | `/admin/orders/:id` | Delete a cancelled order |
| DELETE | `/admin/orders/cancelled` | Delete all cancelled orders |
| GET | `/admin/customers` | Customers |
| GET | `/admin/customers/:id` | One customer with orders |
| GET | `/admin/products` | Products including hidden ones |
| GET / PATCH / DELETE | `/admin/categories` | List, update, delete categories |
| POST | `/admin/discounts` | Bulk discount for all products or one category |
| GET / POST / PATCH / DELETE | `/admin/coupons` | Manage coupons |
| POST | `/admin/coupons/:id/email` | Email a coupon to all subscribers |
| GET / POST / PATCH / DELETE | `/admin/campaigns` | Manage hero banners |
| GET / POST / PATCH / DELETE | `/admin/stories` | Manage stories (photo or video) |
| GET | `/admin/reviews` | All reviews |
| PATCH | `/admin/reviews/:id/hidden` | Hide or show a review |
| DELETE | `/admin/reviews/:id` | Delete a review |
| GET | `/admin/newsletter` | Subscribers |
| GET | `/admin/newsletter/export` | Download subscribers as CSV |
| GET | `/admin/dashboard` | Dashboard data (sales chart, recent orders, best sellers) |
| PATCH | `/admin/customers/:id` | Block or unblock a customer |
| GET | `/admin/customers/export` | Download customers as CSV |
| GET | `/admin/coupons/summary` | Coupon totals (total, active, expired, times used) |
| PATCH | `/admin/campaigns/reorder` | Change the order of hero banners |
| POST | `/admin/campaigns/:id/duplicate` | Copy a hero banner |
| GET | `/admin/reports` | Sales report |
| GET | `/admin/reports/export` | Download the report as CSV |

</details>

### Response format

```json
{ "success": true, "data": { } }
```

Errors return the matching HTTP status and a message:

```json
{ "success": false, "message": "Invalid or expired code" }
```

## Project Structure

```
.
├── public/                 static files
├── src/
│   ├── index.js            app entry (Express, CORS, routes, error handler)
│   ├── config/             database, mail, cloudinary, stripe, shipping, environment
│   ├── constants/          roles, countries
│   ├── routes/             URL list and access rules
│   ├── middleware/         authGuard, role check, optionalAuth, file uploaders
│   ├── controller/         read the request, validate, send the answer
│   ├── services/           business logic (orders, coupons, payments, emails...)
│   ├── models/             Mongoose models
│   ├── schema/             Zod validation schemas
│   ├── helpers/            Cloudinary upload, postal codes, email templates (Pug)
│   └── utils/              tokens, hashing, errors, date parsing
├── .env                    secrets (not committed)
└── package.json
```

## Security

- Passwords are hashed with bcrypt. Reset codes are stored only as hashes.
- Access tokens are short-lived. Refresh tokens are stored in the database (as hashes) and revoked on logout and password change.
- Reset codes expire after 10 minutes, allow 5 wrong tries and can be used once.
- Admin routes are protected by the role middleware.
- Input is validated with Zod and files are checked by type and size (photos 5 MB, videos 40 MB).
- The server never stores card numbers. Payments are handled by Stripe.

## Deployment Checklist

- [ ] Node.js 20.19 or newer on the host
- [ ] Strong random value for every JWT secret
- [ ] Live Stripe key in `STRIPE_SECRET_KEY`
- [ ] `FRONTEND_URL` and `FRONTEND_VERIFY_URL` set to the real website address
- [ ] A real SMTP service in `src/config/mail.js` (Mailtrap only catches test emails and does not deliver to real inboxes)
- [ ] CORS limited to the website address in `src/index.js`
- [ ] MongoDB Atlas network access allows the server
- [ ] `.env` is not in Git

## Troubleshooting

| Problem | Cause and fix |
| --- | --- |
| Photo or video upload fails with "Must supply cloud_name" | The variable must be spelled exactly `CLOUDINARY_CLOUD_NAME` |
| Emails never arrive | Mailtrap is a test inbox. Check the Mailtrap inbox, or switch to a real SMTP service for production |
| Website cannot reach the API | Check `FRONTEND_URL`, CORS and the `VITE_API_URL` of the frontend |
| `MongooseServerSelectionError` | Wrong `DB_URL` or the IP is not allowed in MongoDB Atlas |
| Password reset says "Invalid or expired code" | The code is valid for 10 minutes and 5 tries. Request a new one |

## License

Released under the [MIT License](LICENSE).
