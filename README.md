# FrontendNative

This Expo app runs the Mapbox map on iOS and Android using the native Mapbox SDK. The Expo web target uses Mapbox GL JS. Zoom with a pinch or double-tap, or use the on-map **+** and **−** controls. The app requests foreground location access and shows a marker at your current position. It restores the last map position when available; the **My location** button recenters on you. Parking sign pins use NYC's mapped coordinates and are shown while choosing a parking spot. Selecting a pin zooms in and shows its sign rules. Save that spot, or save without a sign for private/off-street parking.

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
- `LocationMap` renders the current-location marker, saved-car markers, and NYC parking-sign vector tiles. Sign tiles load as map tiles; a tap fetches that sign's full rules from the backend.
- `ParkingAssistant` coordinates parking actions. Parking at the current location or a map-selected location sends coordinates without a sign ID; selecting a sign saves its ID along with its mapped location.
- `useMapViewport` restores and persists the map center and zoom. Native uses SecureStore and web uses localStorage, with the same validated viewport shape.
- `parkingApi` attaches the signed-in Clerk token to user/car requests. The backend remains the source of truth for cars and their current parking locations.

## Configure Mapbox

Create `FrontendNative/.env.local` with a Mapbox **public** access token:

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

Parking data is stored by the Express backend. Set `EXPO_PUBLIC_API_BASE_URL` in `FrontendNative/.env.local` to the backend's reachable URL:

```env
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:3000
```

Use your computer's LAN IP when testing on a physical device; `localhost` on a phone refers to the phone itself. For web on the same computer, `http://localhost:3000` can be used. Restart Expo after changing the value.

The backend needs its existing `DATABASE_URL`, the same app's `CLERK_PUBLISHABLE_KEY`, and its server-side `CLERK_SECRET_KEY` in `Backend/.env`. Do not put the Clerk secret key in the Expo app. Start the backend with `npm run dev`. The API verifies Clerk session tokens and stores each signed-in user's cars and current parking spot in the configured database. NYC parking signs load from public, cacheable vector tiles as the map is panned or zoomed in; tapping a sign fetches its full rule descriptions.

The iOS app target disables Xcode's user-script sandbox so the CocoaPods resource-copy phase can create its temporary resource list. CocoaPods targets retain their default sandbox settings.

## Run on a device or simulator

`@rnmapbox/maps` includes native code and does not run in Expo Go. Build and install the development app first:

```bash
npm run ios
# or
npm run android
```

After the development app is installed, start Metro with:

```bash
npm start
```

Do not open this project in Expo Go. For browser development:

```bash
npm run web
```

After signing in, the app opens the full-screen map. Native builds require the normal iOS or Android development toolchain.
