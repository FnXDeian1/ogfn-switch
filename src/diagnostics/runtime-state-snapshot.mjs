import { timed } from '../kernel/asynchronous-control-flow.mjs';
import { backendEndpointOf, configuredRedirectIp, readConfig } from '../configuration/persisted-settings-repository.mjs';
import { checkBackendHttp } from '../networking/backend-http-reachability-probe.mjs';
import { detectLanIpOrLoopback, listLanCandidates } from '../networking/lan-interface-discovery.mjs';
import { checkPort } from '../networking/tcp-port-availability-probe.mjs';
import { generatedHostsIp } from '../provisioning/atmosphere-hosts/atmosphere-hosts-file-generator.mjs';
import { outputFolderStatus } from '../provisioning/output-folder/output-folder-inspector.mjs';
import { servicesFor } from '../services/redirector-service-catalog.mjs';

export async function collectState(manager) {
  const config = readConfig();
  const detected = detectLanIpOrLoopback();
  const configuredIp = configuredRedirectIp(config);
  const lanIp = !configuredIp || configuredIp === 'auto' ? (detected ?? 'unknown') : configuredIp;
  const { host: backendHost, port: backendPort } = backendEndpointOf(config);
  const definitions = servicesFor(config);

  const [backendProbe, ...serviceProbes] = await Promise.all([
    timed(() => checkBackendHttp(backendHost, backendPort)),
    ...definitions.map((service) => timed(() => checkPort(service.port))),
  ]);

  const services = definitions.map((service, index) => ({
    ...service,
    online: serviceProbes[index].value,
    ms: serviceProbes[index].ms,
    managed: manager?.has(service.id) ?? false,
    pid: manager?.pid(service.id),
  }));

  const candidates = listLanCandidates();
  const lanInfo = candidates.find((candidate) => candidate.address === lanIp) ?? null;
  return {
    config,
    detected,
    configuredIp,
    lanIp,
    lanInfo,
    candidates,
    pinnedMissing: configuredIp !== 'auto' && !candidates.some((candidate) => candidate.address === configuredIp),
    backendHost,
    backendPort,
    backend: { ...backendProbe.value, ms: backendProbe.ms },
    services,
    hostsIp: generatedHostsIp(),
    output: outputFolderStatus(),
  };
}
