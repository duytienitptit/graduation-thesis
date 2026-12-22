# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: groups ordering matching shirts.** Classes, sports teams and clubs (often students) who need a batch of shirts, usually without a ready design. One person orders for the group. Shirt types today: printed shirts (`Áo in hình`), football kits (`Đá bóng`). Volleyball is not offered since 2026-12-21.
- **Designers.** Real designers who take tasks in the designer area, then chat with the customer and send samples on the web.
- **Staff.** Admins (managers) who manage accounts, products and prices, phone customers to confirm orders and watch tasks; production (workshop) staff who receive locked orders and print files.

## Product Purpose

FaxTech lets a group turn an idea into printed shirts without already having a design. The customer picks a shirt, answers a short question set for that shirt type, then designs it with AI or with a real designer, approves the result as 3 required views (front, back, logo close-up), and sends an order request. Customers enter recipient details and pay a 30% deposit. A verified bank webhook automatically creates the order in WAITING_CONTACT, even when the customer closes the page; no separate submit is needed. A manager then phones the customer to confirm fulfilment details and hands the order to production. Bank QR uses SePay with a linked bank account and signed public HTTPS webhook. Payment remains unavailable until configured. The optional MoMo merchant integration is retained.

Success: a group leader goes from idea to a confirmed order with a design they approved, and staff can move each order and design task forward without confusion. FaxTech is meant to run as a real shop after the graduation defense.

## Positioning

The customer chooses, each time, between designing with AI and hiring a real designer, inside one flow: designers see the task live in their designer area and the first one to take it gets it, and the customer chats with them and approves samples on the site. Nothing is printed until the customer has locked the 3 views and a manager has confirmed the order by phone.

## Operating Context

- Kit first (2026-12-21): football customers always start from a real kit; the studio form is for printed shirts only. There is no "which shirt" step (2026-12-22): `/studio` without a sample opens the gallery, and the home page offers "Chọn mẫu áo" and "Chat với designer" (`/messages`). The kit page shows the front and the back as two pictures, each with its own options: logo, team name, sample name and number, before they choose AI or a designer. "Thiết kế với AI" starts from this page and makes all 3 pictures from one press; the studio form is not shown again. "Nhờ designer" opens the chat on the kit page. Going back from a design opens its kit page with the same choices. Kits with a sample name and number come in two groups: national team kits change only the name and number, custom kits also the logo and team name. Both keep the kit's own lettering, so no font is offered.
- Printed shirts (2026-12-22) have two ways and no other questions. The gallery card decides which: the first card, "Tự thiết kế mẫu của bạn", takes one of 6 shirt colours (shown on a blank shirt with nobody wearing it), then artwork or a description; a ready template asks only for the shirt colour, and the AI puts the same print on that shirt. Its print is never edited by AI: the customer makes the picture again or asks a designer.
- Customer flow: choose a product and options, see the estimated price, design (AI generate and edit, or designer task with chat and samples), lock the product with 3 views (2 for a printed shirt: front and close-up), order with a required phone number, follow the order status.
- Designer flow, in one inbox laid out like the customer's (`/designer`): browser notice and live waiting list, take the task (first to press wins), chat and send samples, send the final version.
- Staff flow: admin screens for orders, users, products, tasks, designers, support tickets and logs; workshop screens for receiving handed-off orders, starting production, completing production and recording shipment. Managers have a dedicated workshop monitor with global stage counts, search and event history. Orders carry recipient name, phone and delivery address for the workshop. Production steps are sequential and kept in the order history; customers and admins receive live status updates.
- A customer can cancel within 48 hours.
- Discount flow: managers create custom percentage/fixed codes with limits and copy them for customers. Customers apply a code before generating a QR; the deposit is 30% of the discounted total. Issued payment requests retain their price.
- Real-time updates over Socket.IO (chat, task status, order status).

## Capabilities and Constraints

- Next.js 16, Tailwind 4, shadcn/Base UI, lucide icons. Fonts are loaded with `next/font/google`.
- The product UI is Vietnamese; text must render Vietnamese diacritics correctly.
- Roles: `CUSTOMER`, `DESIGNER`, `ADMIN`, `PRODUCTION`. Visitors can browse the catalog; actions need login (email and password).
- The redesign changes the look only: API calls, sockets and order logic stay as they are. Playwright tests in `e2e/` read UI text and structure, so changes must keep them passing or update them.
- The web app is shared by a 3-person team; Person 1 owns login, products, pricing, orders and the dashboard shell.

## Brand Commitments

- The name **FaxTech** stays. Colors, fonts, logo and the current look may all be replaced.

## Evidence on Hand

- The 3 seeded shirt products in `apps/api/prisma/catalog.data.ts`.
- No real customer photos, testimonials, order counts, partner logos or press exist. Do not invent them.

## Product Principles

1. The group leader should never feel stuck: every step says what happens next and who acts (AI, designer, manager).
2. Nothing prints by surprise: the approved views, price and order status are always visible before commitment.
3. AI and designer are equal choices, not a main path and an upsell.
4. Staff screens favor speed and clarity over expression.
