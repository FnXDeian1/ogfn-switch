import {
  ACCOUNT_HOST,
  HEALTH_CLIENT_ID,
  LIGHTSWITCH_HOST,
  LIGHTSWITCH_PATH,
  OAUTH_TOKEN_PATH,
} from '../kernel/redirector-runtime-constants.mjs';
import { requestOverTls } from '../networking/tls-gateway-request-client.mjs';

let healthToken = null;

async function clientToken(port) {
  const answer = await requestOverTls(ACCOUNT_HOST, OAUTH_TOKEN_PATH, {
    method: 'POST',
    port,
    headers: {
      Authorization: `basic ${Buffer.from(`${HEALTH_CLIENT_ID}:`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!answer.ok || answer.status !== 200) return null;
  try {
    return JSON.parse(answer.body).access_token ?? null;
  } catch {
    return null;
  }
}

export async function checkLightswitch(port = 443) {
  const ask = (token) => requestOverTls(LIGHTSWITCH_HOST, LIGHTSWITCH_PATH, {
    port,
    headers: token ? { Authorization: `bearer ${token}` } : {},
  });
  healthToken ??= await clientToken(port);
  let answer = await ask(healthToken);
  if (answer.ok && answer.status === 401 && healthToken) {
    healthToken = await clientToken(port);
    answer = await ask(healthToken);
  }
  return answer;
}
