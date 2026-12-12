// Online features: leaderboards, codex / stash / achievements backup, run telemetry and online co-op.
//
// Everything here is OFF by default. With `firebase: null` the game opens no network connection beyond
// its own files: no Firebase SDK download, no Firestore, no IP lookup, no TURN relay, no STUN.
// The Co-op and Leaderboard menu entries are hidden, the results screen does not offer score submission,
// and the codex Restore button is hidden. Progress is still kept in localStorage.
//
// To turn online features on, use services YOU own:
//   1. Create a Firebase project, add a Web app and a Cloud Firestore database.
//   2. Paste that Web app's config object into `firebase` below.
//   3. Publish Firestore rules for the collections the game uses: fury_scores, fury_scores_coop,
//      fury_codex, fury_inventory, fury_achievements, fury_runs and rooms (co-op lobbies).
//   4. Optional: deploy your own TURN credentials endpoint (returns { iceServers: [...] }) and set
//      `turnUrl` so co-op works behind strict NATs. Without it co-op connects peer to peer over STUN only.
// Never point these at someone else's project.
export const ONLINE = {
  // Firebase Web app config ({ apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId })
  // or null to keep every online feature off.
  firebase: null,
  // Firestore database id; null means the (default) database.
  firestoreDbId: null,
  // Where the Firebase web SDK is loaded from. Only fetched when `firebase` is set.
  sdkUrl: 'https://www.gstatic.com/firebasejs/12.19.0',
  // Public STUN servers for co-op. Only contacted when co-op is used, which needs `firebase`.
  stunServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
  // Your own TURN credentials endpoint for co-op, or '' for none.
  turnUrl: '',
  // Public IP lookup used to keep one leaderboard row per player, or '' to skip it. Off by default
  // because it sends the player's IP address to a third party. Example: 'https://api.ipify.org?format=json'.
  ipLookupUrl: '',
};

/** True when online features are configured. Everything online checks this first. */
export const ONLINE_ENABLED = !!ONLINE.firebase;
