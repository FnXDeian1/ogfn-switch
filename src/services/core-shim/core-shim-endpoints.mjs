import { WAITING_ROOM_PATH } from '../../kernel/redirector-runtime-constants.mjs';

export const WAITING_ROOM = WAITING_ROOM_PATH;

export const SESSIONS = '/fortnite/api/matchmaking/session';

export const CONTENT_PAGES = '/content/api/pages/';

export const SYSTEM_FILES = '/fortnite/api/cloudstorage/system';
export const ENGINE_INI = 'DefaultEngine.ini';
export const ENGINE_INI_PATH = `${SYSTEM_FILES}/${ENGINE_INI}`;

export const pathOf = (url) => String(url ?? '').split('?')[0];
