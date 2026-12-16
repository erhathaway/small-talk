const loopback = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export function allowDevelopment(
  vercel: string | undefined,
  address: string,
  hostname: string,
) {
  return (
    !vercel &&
    loopback.has(address) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(hostname)
  );
}
