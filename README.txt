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
- Before and after photos (Portal settings > Results) are kept in a private
  storage bucket, "results", in a folder only that account can open. The bucket
  and its rules are in supabase/migrations. These photos need internet to load.
- Technology videos (Portal settings > Videos) are kept the same way in the
  private bucket "videos". The largest file allowed is the lower of 500 MB and
  the file size limit in the Supabase project's Storage settings.
- A new account starts with an empty portal and can begin from scratch or load
  the sample content. Each section has an on/off switch in Portal settings.
- The last saved portal and its photos are kept on the device, so a signed-in
  business can present without internet. Changing settings, and videos, need
  internet. Signing out erases the copy.
- Portal settings > Account > Delete account needs the Supabase edge function
  in supabase/functions/delete-account to be deployed.
- iPad app: open ios/PackagePortal.xcodeproj in Xcode 26 or later. It holds this
  same page, so each App Store version carries the files as they were when built.
- To update the app, replace the files on the host. Devices pick up the
  new version the next time they open the app while online (shown from the
  open after that).
