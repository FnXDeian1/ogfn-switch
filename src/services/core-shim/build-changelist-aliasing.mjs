const CHANGELIST = /(CL-|\d+\.\d+\.\d+-)(\d+)/g;

export function aliasBuildInUserAgent(agent, aliases, onAlias = () => {}) {
  return String(agent).replace(CHANGELIST, (whole, prefix, changelist) => {
    const alias = aliases[changelist];
    if (!alias) return whole;
    onAlias(changelist, alias);
    return `${prefix}${alias}`;
  });
}

export function createBuildAliaser(aliases, logOnce) {
  return (agent) => aliasBuildInUserAgent(agent, aliases, (from, to) => {
    logOnce(`alias:${from}`, `[shim] build CL-${from} is served as CL-${to}`);
  });
}
