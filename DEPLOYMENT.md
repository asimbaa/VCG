# Valourian Capital Production Deployment Guide (valouriancapital.io)

## 1. Environment Variables & Secrets
Required for the `server.ts` production service:
- `GEMINI_API_KEY`: Required for DeepSpace AI and Sovereign AI generation.
- `STRIPE_SECRET_KEY`: Required for global Valourian Global Payouts & direct debit routing.
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, etc.: Required for client-side Sovereign Store & Data synchronization.
- `SMTP_USER`, `SMTP_PASS`: For Workspace Mail server-side routing (Nodemailer).

## 2. Build & Google Cloud Run Configuration
The application runs Express (`server.ts` on Node.js 22 native TypeScript ESM) serving the built Vite `dist/` bundle and `/api/*` endpoints on `0.0.0.0:$PORT`.

```bash
# 1. Install Dependencies
npm install

# 2. Build Production Client Bundle
npm run build

# 3. Start Production Server (reads process.env.PORT)
npm start
```

### Extended Startup Timeout (Cloud Run)
Because the application initializes heavy financial sync and dynamic modules, deploy with an extended startup probe and timeout window (300s) using `cloudrun.service.yaml` or flags:

```bash
gcloud run services replace cloudrun.service.yaml --region=asia-southeast1
# Or CLI deployment:
gcloud run deploy valourian-capital \
  --source . \
  --region=asia-southeast1 \
  --port=8080 \
  --timeout=300 \
  --cpu-boost \
  --memory=2Gi
```

## 3. Sub-Domain Configurations
- **valourian.com.au**: Primary consumer-facing application layer.
- **valouriancapital.io**: Sovereign Hub / Administrative API gateway.

## 4. Security & Compliance
- **Torrens Title Network**: Assets are verified offline and queued for batch synchronization.
- **Biometric Enclave**: Requires WebAuthn / TLS 1.3 minimum for all connections.
