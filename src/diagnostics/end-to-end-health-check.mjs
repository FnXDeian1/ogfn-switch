import { LIGHTSWITCH_HOST, WAITING_ROOM_HOST, WAITING_ROOM_PATH } from '../kernel/redirector-runtime-constants.mjs';
import { timed } from '../kernel/asynchronous-control-flow.mjs';
import { backendEndpointOf, readConfig } from '../configuration/persisted-settings-repository.mjs';
import { checkBackendHttp } from '../networking/backend-http-reachability-probe.mjs';
import { checkPort } from '../networking/tcp-port-availability-probe.mjs';
import { fetchOverTls } from '../networking/tls-gateway-request-client.mjs';
import { servicesFor } from '../services/redirector-service-catalog.mjs';
import { checkLightswitch } from './lightswitch-client-credentials-probe.mjs';

export function expectStatus(probe, expected) {
  return {
    ok: probe.value.ok && probe.value.status === expected,
    status: probe.value.ok ? probe.value.status : null,
    error: probe.value.ok ? null : probe.value.error,
    ms: probe.ms,
    expected,
  };
}

export async function healthCheck(config = readConfig()) {
  const { host: backendHost, port: backendPort } = backendEndpointOf(config);
  const definitions = servicesFor(config);
  const gatewayPort = definitions.find((service) => service.id === 'proxy').port;

  const [backend, ...services] = await Promise.all([
    timed(() => checkBackendHttp(backendHost, backendPort)),
    ...definitions.map((service) => timed(() => checkPort(service.port))),
  ]);
  const waiting = await timed(() => fetchOverTls(WAITING_ROOM_HOST, WAITING_ROOM_PATH, { port: gatewayPort }));
  const lightswitch = await timed(() => checkLightswitch(gatewayPort));

  return [
    {
      id: 'backend',
      label: 'Core Backend',
      target: `${backendHost}:${backendPort}`,
      ok: backend.value.ok,
      status: backend.value.ok ? backend.value.status : null,
      error: backend.value.ok ? null : backend.value.error,
      ms: backend.ms,
    },
    ...definitions.map((service, index) => ({
      id: service.id,
      label: service.label,
      target: `:${service.port}`,
      ok: services[index].value,
      status: null,
      error: services[index].value ? null : 'not listening',
      ms: services[index].ms,
    })),
    { id: 'waitingroom', label: 'Waiting room', target: WAITING_ROOM_HOST, ...expectStatus(waiting, 204) },
    { id: 'lightswitch', label: 'Lightswitch', target: LIGHTSWITCH_HOST, ...expectStatus(lightswitch, 200) },
  ];
}
