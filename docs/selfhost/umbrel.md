# MyPrepstock on Umbrel

Needs **umbrelOS 2.0 or later**: earlier versions serve apps over plain HTTP only, where the app
cannot work offline or scan barcodes ([README](README.md#https-is-required)).

## Install

1. In umbrelOS, open the **App Store**, the **⋯** menu, **Community App Stores**, and add the
   MyPrepstock store: `https://github.com/TheIcarusWings/myprepstock-umbrel`.
2. Open the MyPrepstock store and install **MyPrepstock**.
3. MyPrepstock has been submitted to the official Umbrel App Store
   ([getumbrel/umbrel-apps#1940](https://github.com/getumbrel/umbrel-apps/pull/1940)). Once it is
   accepted, you can install it from there instead.
   Uninstall the community version first; both use port 7737, so your data stays where it is.

## HTTPS: trust your Umbrel once on each device

Umbrel opens MyPrepstock at `https://umbrel.local:7737`. The certificate comes from your Umbrel's
own certificate authority, which your devices don't know yet.

1. In umbrelOS, go to **Settings → HTTPS access** and download the certificate
   (`umbrel-local-ca.crt`).
2. Install it on each phone and computer that will use MyPrepstock. Follow the steps umbrelOS shows
   for iPhone/iPad, Android, Mac, Windows and Firefox. On iPhone you also turn on full trust in
   **Settings → General → About → Certificate Trust Settings**.
3. Open `https://umbrel.local:7737`. No warning should appear.

Clicking through a certificate warning is not enough: the app then can't install for offline use.

## Install the app on each device

- **iPhone/iPad (Safari):** Share → **Add to Home Screen**.
- **Android (Chrome):** ⋮ → **Install app**.
- **Computer (Chrome, Edge):** the install icon in the address bar.

After that it opens from the home screen and works without the network. Your Umbrel only has to
be reachable when there's an update.

## Notes

- **No Umbrel login.** MyPrepstock is set to open without the Umbrel password, so family members
  can install it. It holds no data on the Umbrel. You can turn **Require Umbrel login** on in the
  app's settings in umbrelOS.
- **Same address everywhere.** Use `https://umbrel.local:7737` (or the IP) consistently; data is
  kept per address ([why](README.md#keep-the-same-address)).
- **Away from home:** the app works offline. To reach your Umbrel from outside, use a VPN such as
  Tailscale or WireGuard. Tor works only in Tor Browser, which can't install the app.
- **Backups:** umbrelOS backups have nothing to save for MyPrepstock. Export a backup file in the
  app (**Settings → Export and import**).
