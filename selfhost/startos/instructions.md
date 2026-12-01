# MyPrepstock

Your server only serves the app. Each household's inventory is stored in the browser of each
phone or computer that uses it, never on the server, so the steps below matter more than usual.

## Documentation

- [Running MyPrepstock on your own home server](https://github.com/TheIcarusWings/MyPrepstock/blob/main/docs/selfhost/README.md) — what the server does, HTTPS, addresses and updates.
- [MyPrepstock README](https://github.com/TheIcarusWings/MyPrepstock/blob/main/README.md) — the app's features.

## What you get on StartOS

- One interface, **Web Interface**: the MyPrepstock app, which each person opens in a browser
  and installs to their home screen. After that it works offline.
- No data on the server, no accounts and no settings to manage here. Everything is configured
  inside the app.

## Getting set up

Do these steps on **each** phone and computer that will use MyPrepstock.

1. **Trust your server's Root CA** on the device. The app needs HTTPS without certificate
   warnings to work offline and to use the camera for barcode scanning; clicking through a
   browser warning is not enough. Follow
   [Trusting Your Root CA](https://docs.start9.com/start-os/trust-ca.html). You can skip this on
   a device that only uses a clearnet domain you added to the Web Interface, since that has a
   publicly trusted certificate.
2. **Open the app.** On the **Web Interface**, pick one address that starts with `https://` and
   open it in the device's browser. Use the same address on every device.
3. **Install it.** On iPhone or iPad, open it in Safari and tap **Share**, then **Add to Home
   Screen**. On Android, use Chrome's menu and **Install app** (or **Add to Home screen**). On a
   computer, use the install button in the browser's address bar.
4. Open MyPrepstock from the home screen and follow its setup.

## Using MyPrepstock

### Your data lives in each browser

The inventory is kept by the browser, separately for each address. If you open the app at a
different address (the IP instead of the `.local` name, a new port, a new domain) or on a new
device, it starts empty. Your data is not lost; it is still at the old address on the old
device.

So keep using the same address, and before you change the address or move to a new device:

1. In the app, open **Settings**, then **Export and import**, and export a **Backup file**
   (JSON).
2. Open the app at the new address or on the new device, go to the same screen and import that
   file.

Export a backup file regularly too. StartOS backups of this service do not contain your
inventory, because the server never has it.

### Updates

When this service is updated, each device shows **Update ready** the next time the app is
opened while it can reach your server. Tap **Reload** to apply it.

### Barcode lookups

When you scan a barcode, the app can look the product up on Open Food Facts. That request goes
from the phone, not from your server. You can turn lookups off in the app's Settings.
