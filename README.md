# CarFrnd Customer QR Website (`carfrndwebsite`)

Customer-facing QR scanning, vehicle registration + OTP verification, and Exotel Call-Only portal.

## Quick Start

Ensure the API server in `C:\Users\PC\Desktop\carfrndwebsite-dashboard` is running on `http://localhost:5100`, then run:

```powershell
npm run dev
```

Opens at `http://localhost:5175`.

## Routes

- `/` — Camera QR scanner & Sticker ID lookup
- `/qr/:stickerId` (and `/scan/:stickerId`) — Smart QR router:
  - `pending_registration` -> Customer & Vehicle registration + OTP verification
  - `active` -> Displays **only** the Exotel Call option (zero PII exposed)
  - `deactivated` -> Displays deactivated notice with zero previous customer info
