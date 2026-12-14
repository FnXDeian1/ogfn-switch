export const DEFAULT_DNS_PORT = 53;
export const DEFAULT_HTTPS_PORT = 443;
export const DEFAULT_HTTP_PORT = 80;
export const DEFAULT_SHIM_PORT = 3552;
export const DEFAULT_BACKEND_HOST = '127.0.0.1';
export const RESOLVER_FALLBACK_BACKEND_PORT = 8080;
export const SETUP_FALLBACK_BACKEND_PORT = 3551;
export const DEFAULT_QOS_PORT = 22223;
export const DEFAULT_QOS_REGION = 'NAE';

export const WAITING_ROOM_HOST = 'fortnitewaitingroom-public-service-prod.ol.epicgames.com';
export const WAITING_ROOM_PATH = '/waitingroom/api/waitingroom';
export const ACCOUNT_HOST = 'account-public-service-prod.ol.epicgames.com';
export const OAUTH_TOKEN_PATH = '/account/api/oauth/token';
export const LIGHTSWITCH_HOST = 'lightswitch-public-service-prod06.ol.epicgames.com';
export const LIGHTSWITCH_PATH = '/lightswitch/api/service/bulk/status?serviceId=Fortnite';

export const HEALTH_CLIENT_ID = 'ogfnswitch-healthcheck';

export const SERVICE_IDS = Object.freeze(['dns', 'proxy', 'shim']);
export const SERVICE_START_ORDER = Object.freeze(['shim', 'proxy', 'dns']);
