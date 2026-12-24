// The networking library's front door: the only file a game names. See docs/networking-library.md.
// Games in the wild depend on what this file exports, so it only ever gains things.
const RELEASE_NAME = /^(\d{1,6}|next)$/;

const orUnreachable = loading => loading.catch(() => { throw new Error('unreachable'); });

// The query gets past caches that keep .js files for hours.
const newestRelease = () => orUnreachable(import(`./latest.js?asked=${Date.now()}`)).then(({ release }) => release);

function load(release) {
  if (!RELEASE_NAME.test(release)) throw new Error('unreachable');
  return orUnreachable(import(`./releases/${release}/session.js`));
}

let listingRelease = null;

export async function listGames(options) {
  listingRelease ??= await newestRelease();
  return (await load(listingRelease)).listGames(options);
}

export async function hostGame(options) {
  const release = await newestRelease();
  return (await load(release)).hostGame({ ...options, release });
}

// Everyone in a room runs the release it was opened with, however old.
export async function joinGame(options) {
  const joinWith = async release => (await load(release)).joinGame({ ...options, release });
  try {
    return await joinWith(await newestRelease());
  } catch (error) {
    if (error.message !== 'other-release') throw error;
    return joinWith(error.release);
  }
}

export const newPlayerId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
