# Exit Value for Seeker (Solana dApp Store)

The Android app is a Trusted Web Activity (TWA): a thin native shell that opens https://exit-value-seven.vercel.app full screen. Everything else is the web app:

- `src/app/manifest.ts` and `public/icon-*.png`: the installable web app manifest the shell is built from.
- `src/components/mobile-wallet.tsx`: on Android, registers **Mobile Wallet Adapter**, so the phone's wallet (Seed Vault, Phantom, Solflare…) appears in every "Sign with" list. Wallets that only sign-and-send are handled by `signOrSend` in `src/lib/wallet-client.ts`.
- `src/app/.well-known/assetlinks.json/route.ts`: proves the app and the site belong together, so there's no browser bar. Set `ANDROID_CERT_SHA256` in Vercel to the signing certificate's SHA-256.

## Build the APK

Needs JDK 17 and the Android SDK (both are on this Mac), plus `npm i -g @bubblewrap/cli`.

```bash
cd mobile
# once: the signing key. Keep it and its passwords safe: every dApp Store update must be signed with the same key.
keytool -genkeypair -v -keystore exit-value.keystore -alias exit-value -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -keystore exit-value.keystore -alias exit-value | grep SHA256   # -> ANDROID_CERT_SHA256 in Vercel

bubblewrap update --manifest=./twa-manifest.json   # generates the Android project from twa-manifest.json
bubblewrap build                                   # -> app-release-signed.apk
adb install app-release-signed.apk                 # try it on a phone or emulator
```

The site must be deployed with the manifest, icons and `ANDROID_CERT_SHA256` before the app opens without a browser bar.

## Publish to the dApp Store

With the `@solana-mobile/dapp-store-cli` and the publisher portal (https://dappstore.solanamobile.com): create the publisher, the app and the release (each is minted as an NFT on mainnet, so the publishing wallet needs a little SOL), attach the signed APK, screenshots and the listing text, then submit for review. Follow the portal's current steps; review usually takes a few days.
