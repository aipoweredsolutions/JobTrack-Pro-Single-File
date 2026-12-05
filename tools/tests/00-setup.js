// Test harness: the app is a single file opened from disk, so no server or routing is needed.
// Run this first in each session. The runner sets __APP__ (test build) and __RELEASE__ (JobTrack-Pro.html).
async (page) => {
  const ctx = page.context();
  await ctx.setOffline(false);
  await ctx.unrouteAll();
  return 'setup ready: ' + __APP__;
}
