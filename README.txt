PACKAGE PORTAL - INSTALLABLE APP
================================
This folder is the complete app. Keep all files together.

1. PUT IT ONLINE (once)
   Upload this whole folder to any HTTPS web host, for example by dragging it
   onto app.netlify.com/drop. You get a link such as https://your-name.netlify.app

2. INSTALL ON EACH DEVICE (open the link once while online)
   iPad / iPhone : open in Safari > Share > Add to Home Screen
   Android       : open in Chrome > tap "Install" (or menu > Install app)
   Mac / Windows : open in Chrome or Edge > install icon in the address bar

3. OFFLINE
   After the first open, the app works with no internet.

NOTES
- Each business creates its own account (email and password) on the sign-in
  screen. Its Portal settings (business name, packages, treatments, prices)
  are saved to that account and open on any device it signs in from.
- Accounts and settings are kept in the Supabase project "Package Portal".
- To update the app, replace the files on the host. Devices pick up the
  new version the next time they open the app while online (shown from the
  open after that).
- Monthly subscription: Portal settings > Billing. The server part is
  supabase/functions/billing (price is set at the top of index.ts). The Stripe
  key is stored as STRIPE_SECRET_KEY in Supabase, never in these files.
