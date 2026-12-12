export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** A display name guessed from an email address: "riya.sharma42@x.com" → "Riya Sharma". */
export function nameFromEmail(email: string) {
  const local = email.split("@")[0];
  const words = local
    .replace(/[._+-]+/g, " ")
    .replace(/\d+/g, "")
    .trim();
  return words ? words.replace(/\b\w/g, (c) => c.toUpperCase()) : local;
}
