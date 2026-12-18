# Working on the ParkD client

Start with [environment and development setup](../README.md). ParkD shares its parking workflow across three platforms. Web and native use different map renderers and navigation, so test both implementations when a change crosses that boundary.

## Find the code for a task

| Task | Start here | Also check |
| --- | --- | --- |
| Change sign-in or app startup | [app.jsx](../app.jsx), [index.js](../index.js) | Clerk provider, token cache and platform-specific sign-in UI |
| Change navigation | [Native home](../src/screens/HomeScreen.jsx), [Web home](../src/screens/HomeScreen.web.jsx) | Native modal state, web panel dismissal and return to the map |
| Change markers or map gestures | [Native map](../src/components/LocationMap.jsx), [Web map](../src/components/LocationMap.web.jsx) | [Location tracking](../src/hooks/useCurrentLocation.js), [viewport persistence](../src/hooks/useMapViewport.js) |
| Save, move or edit a spot | [ParkingAssistant](../src/components/ParkingAssistant.jsx) | [FindParkedCar](../src/components/FindParkedCar.jsx), [parkingApi](../src/lib/parkingApi.js) |
| Add or rename cars | [ProfileScreen](../src/screens/ProfileScreen.jsx) | Nickname uniqueness, selected car, parked pins and [color choices](../src/lib/carColors.js) |
| Edit the signed-in account | [AccountScreen](../src/screens/AccountScreen.jsx), [AccountSettings](../src/screens/AccountSettings.jsx) | Clerk contact verification, account photo and session actions |
| Report a sign | [ReportSign](../src/components/ReportSign.jsx) | Public sign ID versus a user-selected missing-sign point |
| Change the web admin dashboard | [AdminWorkspace](../src/screens/AdminWorkspace.web.jsx), [SignEditor](../src/screens/SignEditor.web.jsx) | [Dashboard CSS](../src/screens/AdminWorkspace.web.css), confirmation and audit reason |
| Change CSV uploads | [AdminImports](../src/screens/AdminImports.jsx) | Raw file transport, job polling, sample map and approval |
| Change loading feedback | [Native loader](../src/components/ParkingLoader.jsx), [Web loader](../src/components/ParkingLoader.web.jsx) | [Web animation styles](../src/components/ParkingLoader.web.css) and reduced motion |

## Trace a parking action

### From app launch to map

The home screen waits for session state and the saved viewport before mounting the map. [Startup viewport logic](../src/lib/mapStartupViewport.js) keeps the saved center and caps the restored zoom at 15. With no saved view, the initial camera uses Midtown Manhattan at zoom 9. The first available location can recenter the camera. The fallback center does not restrict the map to New York.

The foreground watcher and a one-time location request can complete in either order. Keep permission denial, waiting for a fix and a valid position distinct. A driver can still choose a spot manually when GPS is unavailable.

Both maps use `[longitude, latitude]` for map coordinates. Parking requests use `{ latitude, longitude }`. Check this conversion when a marker appears on the wrong continent. A native manual press starts in screen pixels and needs conversion before it becomes a parking location.

### From a tap to a saved spot

1. The home screen tracks the selected sign, picked location and parking mode. The assistant manages car selection and confirmation.
2. A sign badge contains an ID and summary. The assistant fetches the public detail record on selection and ignores a response if the selection changes. An empty detail list and a request that has not completed are different states.
3. GPS and manual placement send a null sign ID. A sign-based save links the public sign to the private spot. The user can add a note up to 240 characters.
4. The API returns the new spot ID, save time and reminder decision. The assistant updates the car list and sends only parked cars to the home screen. The finder and the map then refer to the same saved spot.
5. Clearing a spot or editing a note uses the specific spot ID. A 409 can mean another device already replaced it. Reload state before offering another edit. Retrying against the replacement ID without confirmation could remove the newer spot.

A sign can appear on the map without supporting a reminder. Eligibility comes from the server and currently depends on supported NYC street-cleaning rules. Do not infer reminder availability from badge color.

## State and device storage

| Data | Lifetime and owner |
| --- | --- |
| Cars, selected car, current spots and notes | The API is authoritative. [useParkedCars](../src/hooks/useParkedCars.js) projects saved spots into the map and finder. |
| Last synced parking snapshot | Keyed by Clerk user ID. Native uses [a document file](../src/lib/parkedCarsStorage.js). Web uses [localStorage](../src/lib/parkedCarsStorage.web.js). |
| Last map view | Device-level preference. Native uses [SecureStore](../src/lib/mapViewportStorage.js). Web uses [localStorage](../src/lib/mapViewportStorage.web.js). |
| Current selection, draft pin and open panel | React state. Navigation can dismiss the draft without writing a spot. |

[The snapshot serializer](../src/lib/parkedCarSnapshot.js) includes names, car details, saved coordinates, time, notes and an optional sign street. Treat it as private data. It omits full rules and reminder decisions. A delayed storage read must not overwrite a newer API response. The hook checks the account ID before showing a cached snapshot and queues writes in order.

Offline access is limited to the last available snapshot. The app has no offline mutation queue. On web the client must already be open or available from the browser cache. Do not promise that cached map tiles or current sign details will be available.

## Admin workflow

The Clerk role controls visibility. The server checks permission again for every admin action. Web uses the full dashboard. Native exposes the importer through the account flow.

- **Reports** — A report shares either a public sign ID or an explicit missing-sign location with a note. Approval records a decision. Editing the public sign is a separate action.
- **Signs & map** — Moving a pin changes a draft. Save with the record version and an audit reason. If a newer edit exists, refresh and compare before reapplying a change.
- **Data imports** — Upload a UTF-8 CSV for one city. Known or inferred sources with enough mapped fields automatically start preview. Otherwise complete the missing fields. The web map shows up to five accepted locations. Confirm the city, exclusions and source identity before publishing.
- **Import history** — Refresh after a lost connection. Closing a page does not cancel publication. Rollback eligibility depends on newer batches, sign edits and saved spots.
- **Users and activity** — A role change affects Clerk. Check the account and activity log before retrying an interrupted change.

The initial upload uses `text/csv`. Subsequent requests use the job ID and JSON. The first preview can start before React has rendered the editable mapping, so it uses the numeric bounds returned by the upload. Later previews parse the bounds field. Preview and approval return HTTP 202 while the server works. Only `published` indicates a completed import.

## Test placement

In development only, set EXPO_PUBLIC_TEST_ADS=1 and EXPO_PUBLIC_AD_KILL_SWITCH=0 and restart Expo. Open a non-admin profile outside a parking flow. The local mock uses synthetic consent and a free entitlement. Closing within 1.5 seconds cancels the placement. The process shares a 30 minute cooldown and a rolling cap of three per 24 hours. Restarting resets the mock. Remove either setting and restart to disable. No advertising service, tracking or purchase flow is connected. Live consent, entitlement verification, durable caps and remote shutdown require approval and integration before any release.

## Location privacy

The native client uses device-only SecureStore entries in bounded chunks. Web uses sessionStorage unless EXPO_PUBLIC_PERSIST_LOCATION=1 opts a trusted build into persistent local storage. Snapshots expire on access after 24 hours. Startup clears legacy files, account changes clear mismatched caches and logout clears both keys. The server remains authoritative. Verify offline restart, sign-out, user switching and app upgrade on both devices and web.

## Verify a change

Run these commands from `ParkD-Frontend`.

```sh
npm test
npm run lint
npx expo export --platform all
```

The export validates bundling. Use a development build and a browser for interaction checks. Use test accounts and a development database for any steps that change data.

| Scenario | Expected result |
| --- | --- |
| Launch with a saved close-up, then deny location | The previous center remains usable at neighborhood zoom or wider. |
| Switch between two sign pins quickly | Only the latest selection supplies the displayed details. |
| Park two cars, select one and clear its spot | The other pin stays visible. The cleared car remains in the profile. |
| Replace a spot in a second session before clearing the first | The old action reports a conflict and the newer spot survives. |
| Load saved pins, disconnect, then change accounts after reconnecting | Cached pins belong only to the original account. |
| Upload a preview and leave without approving | Public signs stay unchanged. No background approval is sent. |
| Enable reduced motion and open a loading screen | The task label remains readable without continuous car motion. |

For a new source format, pair these checks with `docs/IMPORTS.md` in the backend repository. For native configuration changes, see the [build instructions](../README.md) and the wrappers under [plugins](../plugins/).
