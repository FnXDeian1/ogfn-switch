import dgram from 'node:dgram';

const QOS_PING_LENGTH = 22;
const QOS_MAGIC_A = 0xAAAAAAAA;
const QOS_MAGIC_B = 0xBBBBBBBB;

export const isQosPing = (packet) => packet.length === QOS_PING_LENGTH
  && packet.readUInt32BE(14) === QOS_MAGIC_A && packet.readUInt32BE(18) === QOS_MAGIC_B;

export function buildQosSection({ region, address, port }) {
  return Buffer.from([
    '',
    '[/Script/Qos.QosRegionManager]',
    '!DatacenterDefinitions=ClearArray',
    `+DatacenterDefinitions=(Id="OGFNSwitch", RegionId="${region}", bEnabled=true, Servers[0]=(Address="${address}", Port=${port}))`,
    '',
  ].join('\r\n'));
}

export function createQosResponder({ config, writeLog }) {
  let socket = null;
  let answering = false;
  const seen = new Set();

  function start() {
    socket = dgram.createSocket('udp4');
    socket.on('message', (packet, from) => {
      if (!isQosPing(packet)) return;
      socket.send(packet, from.port, from.address);
      if (!seen.has(from.address)) {
        seen.add(from.address);
        writeLog(`[shim] datacenter ping from ${from.address} answered`);
      }
    });
    socket.on('error', (error) => {
      writeLog(`[shim] datacenter pings: ${error.code ?? error.message}, Epic's datacenters are left in place`);
      answering = false;
      socket.close();
    });
    socket.bind(config.qos.port, config.qos.bindHost, () => {
      answering = true;
      writeLog(`[shim] answering datacenter pings on UDP ${config.qos.bindHost}:${config.qos.port} for region ${config.qos.region}`);
    });
  }

  function stop() {
    answering = false;
    try {
      socket?.close();
    } catch {}
    socket = null;
  }

  return {
    start,
    stop,
    isAnswering: () => answering,
    section: buildQosSection({ region: config.qos.region, address: config.redirectIp, port: config.qos.port }),
  };
}
