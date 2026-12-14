import { clientFromLogLine, lastClientInLogs } from '../networking/console-presence-detector.mjs';

export function createConsolePresenceTracker({ seedFromLogs = true } = {}) {
  const seen = { ip: null, at: 0 };

  const note = (client) => {
    if (client && client.at >= seen.at) Object.assign(seen, client);
  };

  if (seedFromLogs) note(lastClientInLogs());

  return {
    noteLogLine(text) {
      note(clientFromLogLine(text));
    },
    noteConnected(clients, now = Date.now()) {
      if (!clients.length) return;
      note({ ip: seen.ip && clients.includes(seen.ip) ? seen.ip : clients[0], at: now });
    },
    snapshot(clients) {
      return { connected: clients.length > 0, ip: seen.ip, lastSeen: seen.at || null };
    },
  };
}
