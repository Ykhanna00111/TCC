export function isStrongSecret(secret: string | undefined): secret is string {
  return Boolean(
    secret &&
      Buffer.byteLength(secret) >= 32 &&
      new Set(secret).size >= 12,
  );
}
