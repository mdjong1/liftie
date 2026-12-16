import { Agent, fetch } from 'undici';
import { LIFTIE_USER_AGENT } from '../env.js';

// undici's default 10 s connect timeout includes the TLS handshake; Lumiplan's takes 20-30 s at peak.
// fetch must come from the same undici as Agent: Node's bundled one rejects a foreign Agent.
const dispatcher = new Agent({ connect: { timeout: 60_000 } });

export default function request({ host, pathname, query }) {
  const fullUrl = new URL(pathname, host);
  if (query) {
    fullUrl.search = new URLSearchParams(query).toString();
  }
  return fetch(fullUrl, {
    dispatcher,
    headers: {
      'User-Agent': LIFTIE_USER_AGENT,
      Accept: '*/*'
    }
  });
}
