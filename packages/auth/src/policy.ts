const JUNIA_ROOT_DOMAIN = "junia.com";

export function isJuniaEmail(email: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const atIndex = normalizedEmail.lastIndexOf("@");

  if (atIndex <= 0 || atIndex === normalizedEmail.length - 1) {
    return false;
  }

  const domain = normalizedEmail.slice(atIndex + 1);
  return domain === JUNIA_ROOT_DOMAIN || domain.endsWith(`.${JUNIA_ROOT_DOMAIN}`);
}
