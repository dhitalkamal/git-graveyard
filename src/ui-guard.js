// the host header must name this server on its real port; this stops dns rebinding
export function checkHost(host, port) {
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}
