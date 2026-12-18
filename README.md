# ParkD client

[Developer guide](docs/DEVELOPMENT.md) · [Environment setup](#configure-mapbox) · [Admin workspace](#admin-workspace-and-sign-reports) · [Testing](docs/DEVELOPMENT.md#verify-a-change)

The repository directory is `ParkD-Frontend`. The Expo project and installed development app use the name **FrontendNative**.

This Expo app runs the Mapbox map on iOS and Android using the native Mapbox SDK. The Expo web target uses Mapbox GL JS. Zoom with a pinch or double-tap, or use the on-map **+** and **−** controls. The app requests foreground location access and shows a marker at your current position. It restores the last map position when available; the **My location** button recenters on you. While choosing a parking spot, drivers can see public sign pins in cities with published data. Selecting a pin zooms in and shows its sign rules. Save that spot, or save without a sign for private/off-street parking.

## Local web quick start

1. Configure the three public environment values below. Use the same Clerk application as the API.
2. Start the API from the separate `ParkD-Backend` directory. Check its `/health` endpoint.
3. In `ParkD-Frontend`, run `npm ci` on a fresh checkout and then `npm run web`.
4. Sign in and open the map. For device builds and troubleshooting, see the platform instructions below.

## Project structure

- `app.jsx` is the app entry component and root Clerk provider.
- `index.js` registers `app.jsx` with Expo.
- `src/screens/` contains full-page views, with `.web.jsx` variants where platform UI differs.
- `src/components/` contains map and other UI components used by screens.
- `src/hooks/` contains reusable React hooks.
- `src/lib/` contains shared non-UI logic.

The app source is JavaScript and JSX; the unused TypeScript starter files and TypeScript tooling have been removed.

## How the frontend works

- `HomeScreen` owns app-level state and keeps the map mounted while account or car profiles are shown in a modal. `.web.jsx` files provide the web-specific screen and map implementations.
- `LocationMap` renders the current-location marker, saved-car markers, and published parking-sign vector tiles. Sign tiles load as map tiles; a tap fetches that sign's full rules from the backend.
- `ParkingAssistant` coordinates parking actions. Current-location and map-picked spots share a pin preview before saving. The confirmation names the car and indicates when the save replaces its existing spot. GPS and manual spots save without a sign ID. A sign-based save stores the linked sign ID and its mapped location.
- Tap a parked-car pin or **Find my car** to center the map on a saved spot and see when it was saved. Switch between parked cars in the panel, open walking directions in Google Maps, or confirm **I moved my car** to clear that car’s saved spot.
- Add a note when saving a spot or edit it in **Find my car**. Signed-in accounts can view their last synced pins, notes, and coordinates offline. Parking changes and live maps require a connection. On web, the app page must already be open or available in the browser cache.
- For supported NYC street-cleaning signs, enable **Email parking reminders** while saving or in **Find my car**. ParkD shows a warning when a spot saved after 7 p.m. has a restriction the next day. Email delivery requires the backend's scheduled reminder worker and a verified account email.
- `useMapViewport` remembers the main map view as you pan, zoom, or recenter. On launch, it restores that area at neighborhood zoom or wider. With no saved view, the map centers on your location once if available. Native uses SecureStore and web uses localStorage.
- `parkingApi` attaches the signed-in Clerk token to user/car requests. The backend remains the source of truth for cars and their current parking locations.

## Configure Mapbox

Create `ParkD-Frontend/.env.local` with a Mapbox **public** access token:

```env
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=pk.your_public_token
```

Do not use a secret token beginning with `sk.` in a client app. Restart Expo after changing the environment file.

## Configure Clerk

The map requires users to sign in. Add the Clerk **publishable** key from your Clerk Dashboard to the same local environment file:

```env
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_publishable_key
```

Enable the Native API in Clerk Dashboard and register these app identifiers under **Native applications**:

- iOS bundle identifier: `com.parkd.management-ui`
- Android package: `com.parkd.management_ui`

The native sign-in/sign-up and profile screens use Clerk's native components. They require a development build and are not available in Expo Go. The web target uses Clerk's web sign-in component.

## Configure the backend

Parking data is stored by the Express backend. Set `EXPO_PUBLIC_API_BASE_URL` in `ParkD-Frontend/.env.local` to the backend's reachable URL:

```env
EXPO_PUBLIC_ALLOW_DEV_HTTP=1
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:3000
```

Release and preview builds require HTTPS. Set EXPO_PUBLIC_API_BASE_URL before EAS builds and omit EXPO_PUBLIC_ALLOW_DEV_HTTP. Use HTTP only with test accounts on a trusted development network.

Use your computer's LAN IP when testing on a physical device; `localhost` on a phone refers to the phone itself. For web on the same computer, `http://localhost:3000` can be used. Restart Expo after changing the value.

The backend needs its existing `DATABASE_URL`, the same app's `CLERK_PUBLISHABLE_KEY`, and its server-side `CLERK_SECRET_KEY` in `ParkD-Backend/.env`. Do not put the Clerk secret key in the Expo app. Start the backend with `npm run dev`. The API verifies Clerk session tokens and stores each signed-in user's cars and current parking spot in the configured database. Published parking signs load from public, cacheable vector tiles as the map is panned or zoomed in; tapping a sign fetches its full rule descriptions.

The iOS app target disables Xcode's user-script sandbox so the CocoaPods resource-copy phase can create its temporary resource list. CocoaPods targets retain their default sandbox settings.

## Test ParkD on a real phone

ParkD needs its own **FrontendNative development build** to load native Mapbox and Clerk code. Metro serves JavaScript and reloads it while you work. Even when Metro prints `Android Bundled`, the installed app still needs those native modules. Expo Application Services (EAS) can compile the Android installer in the cloud, so this workflow works without Android Studio or a USB cable. [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)

### First-time EAS setup

This checkout is already linked to an EAS project and has a `development` profile in `eas.json`. Repeat project setup only for a new, unlinked project. Run these commands from `ParkD-Frontend`.

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
```

1. Complete Expo sign-in in the Mac browser if prompted.
2. Choose the Expo account that will manage the project and its builds. For this setup, we chose the personal `guarochief` account and accepted creation of `@guarochief/FrontendNative`.
3. Choose **All** to configure cloud builds for Android and iOS, or **Android** if you only need Android. You can build and install either platform separately. [EAS setup](https://docs.expo.dev/build/setup/)

### Build and install on Android

```bash
npx eas-cli@latest build --platform android --profile development
```

For a first Android build, accept **Generate a new Android Keystore?** if the app has no existing signing key. Expo stores the keystore and uses it to sign the APK. Reuse the existing upload key if this Android app is already published on Google Play. [EAS signing credentials](https://docs.expo.dev/app-signing/app-credentials/)

When the build finishes, open the **EAS APK download link** on your Android phone and install the APK. The installed app appears as **FrontendNative**. [Install an EAS APK on a phone](https://docs.expo.dev/build-reference/apk/#physical-device)

### Connect to Metro for everyday testing

Keep your phone and computer on the same Wi-Fi network. Start Metro from `ParkD-Frontend`.

```bash
npm start -- --lan
```

Open **FrontendNative** and connect to Metro, or scan the new QR code. Use the **EAS link** to install the app and the **Metro QR code** to load your JavaScript in the installed app. JavaScript-only edits reload over Wi-Fi. Rebuild the development app after changes to native dependencies, Expo SDK version, or native configuration. [Use a development build](https://docs.expo.dev/develop/development-builds/use-development-builds/)

| What you see | What to check |
| --- | --- |
| Android says no app can open `exp+frontendnative://` | Verify that **FrontendNative** is installed on the phone, then scan the Metro QR again. |
| Metro prints `Unable to determine redirect location` | Stop Metro and rerun `npm start -- --lan --scheme exp+frontendnative` to set the development app's URL scheme explicitly. |
| `@rnmapbox/maps native code not available` | Confirm the bundle is opening in **FrontendNative**. If it already is, rebuild and reinstall the app so it includes the native Mapbox module. |
| The app opens but cars or parking signs fail to load | In the phone's browser, open `http://<computer-LAN-IP>:3000/health` to check the backend. Confirm `EXPO_PUBLIC_API_BASE_URL` uses that reachable address and restart Metro after any change. |

### iPhone, local builds, and web

For EAS on a real iPhone, use `npx eas-cli@latest build --platform ios --profile development`. Apple Developer Program membership is required for EAS device signing. A local Xcode build on a Mac can use a free Apple account for personal testing. [Expo development build options](https://docs.expo.dev/develop/development-builds/introduction/)

Run `npm run ios` or `npm run android` for a local simulator or emulator build. Add `-- --device` to target a connected phone with the local toolchain. Use `npm run web` for browser development.

## Reading the frontend logs

Run Expo and the API in separate terminals. Expo can show its own build output and JavaScript logs from a connected development build in the same terminal.

| Output | Where it comes from and what to check |
| --- | --- |
| `[ParkD map]` or `[ParkD location]` | App-owned messages for a map setup, storage, or location-tracking failure. A missing first GPS fix is routine while the location watcher waits for an update. |
| `env: load`, `env: export`, or Metro bundling progress | Expo startup or bundling. The environment notices list filenames and setting names. |
| `Mapbox [warning]` or `Mapbox [error]` | The native Mapbox bridge. For map load failures, check the public token and network. For missing sign pins, check the API base URL and tile requests at zoom 16–20. |
| Clerk development-key warning | Expected when using Clerk test keys locally. Check the Clerk environment if you see this in a deployment. |
| Xcode, CocoaPods, Gradle, or device logs | Build or native runtime output. Inspect it in Xcode or Console on iOS, or Android Studio Logcat on Android. |

Native Mapbox forwards warnings and errors to JavaScript by default. The bridge skips the known `Mbgl-HttpRequest` tile-cancellation warning emitted when a request is no longer needed. For a native map investigation, start Expo with `EXPO_PUBLIC_MAPBOX_DEBUG=1 npm start`. This restores verbose bridge output in development builds. Direct native and system logs have their own settings.

Clerk's native config plugin prints two routine “plugin loaded” messages each time Expo evaluates its config. The local wrapper skips those exact messages during setup and leaves build warnings and errors visible. Run `EXPO_DEBUG=1 npm start` to show them again and enable Expo CLI diagnostics.

For JavaScript, open React Native DevTools by pressing `j` in the Expo terminal with a development build connected. On web, use the browser Console and Network tabs. For HTTP failures, see “Reading the API logs” in the backend README. When sharing a log excerpt, remove tokens, user data, and coordinates.

See Expo's [log locations and commands](https://docs.expo.dev/workflow/logging/) for platform-specific details.

## Admin workspace and sign reports

Use a Clerk account with public metadata role `admin`. On web, open the profile photo and choose **Admin dashboard**. Use **Back to map** to return. Native administrators retain the mobile CSV importer.

Open **Data imports** to preview one city's CSV. Review the detected city, mapped fields, excluded rows and sample pins. Use **Edit mapping** for corrections. **Publish to live map** asks for confirmation before changing public signs. Once the multi-city API and client are deployed, uploading another supported city requires no new app build. Street-cleaning reminders still depend on NYC rules.

Open **Signs & map** to search by street, city, borough, code or ID. Select a result, move its pin if needed, and review the changes. Enter a reason to commit an edit. Report decisions are separate from public rule changes. **Import history** covers publications made after the history feature is installed.

In the parking flow, select a sign and choose **Report a sign issue**. To report a missing sign, preview a pin, check its location, and choose **Report a missing sign here**. Sending a report does not save a parking spot. Avoid personal details in the note.
