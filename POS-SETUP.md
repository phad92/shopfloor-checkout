# FadronPOS setup

## Windows till

1. Unzip `FadronPOS-win32-x64.zip`.
2. Open `FadronPOS.exe` inside the extracted folder. Keep the other files beside it.
3. On first run, enter the shop name and create the administrator's six-digit PIN.
4. Add each cashier under **Settings → Cashiers & secure PINs**. Each person gets their own PIN.

The app is unsigned, so Windows SmartScreen may show an unknown-publisher warning. Choose **More info → Run anyway** only for the package you downloaded here.

## Epson-compatible receipt printer and cash drawer

1. Install the printer's Windows driver and connect it by USB.
2. Print a Windows test page to confirm the driver works.
3. Connect the drawer's printer cable to the printer's drawer-kick socket.
4. In FadronPOS, open **Settings → Receipt & cash drawer** and select the Windows printer.
5. Leave **Open cash drawer after sale** enabled and use **Test cash drawer**.

FadronPOS sends raw ESC/POS receipt data through the installed Windows printer queue. The drawer pulse uses the common `ESC p 0` command. Some printer-compatible models use a different pulse and need a small command change.

## Activate WooCommerce sync

Publishing and the WooCommerce connection were not approved during the initial build, so the supplied app starts with a demo catalog and cannot contact the store yet.

1. Connect the existing WooCommerce store through the project's WooCommerce connector.
2. Publish the web app so its sync endpoint is reachable.
3. Create a strong random key of at least 32 characters on your own machine. Do not send it in chat.
4. Save that value as the project's `POS_TILL_KEY` secret, replacing the generated value.
5. In FadronPOS, open **Settings → WooCommerce sync**. Enter the published app address and the same key.
6. Save, choose **Test connection**, then **Products → Sync products**.

The key stays on this one till. Never put the WooCommerce consumer key or secret into the desktop settings.

## Offline sales and reconciliation

- A sale is saved locally before any network request is attempted.
- Offline sales remain marked **Pending** under **Sales & sync**.
- The app retries automatically after connectivity returns and every 30 seconds.
- Each sale has a stable UUID stored in WooCommerce as `_pos_sale_id`; the sync service checks it before creating an order to prevent duplicates during retries.
- WooCommerce orders are created as paid, completed cash orders so normal store stock handling reduces inventory.
- Do not clear the app's local data or uninstall it while sales are still pending.

## Scope

This MVP supports one shop, one till, simple WooCommerce products, cash payment, local PINs, offline sales, Epson-compatible receipts, and drawer triggering. Physical printer and drawer operation must be tested on the actual Windows hardware.
