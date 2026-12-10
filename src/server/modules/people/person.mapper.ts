import type { PersonDTO } from "@/shared/contracts";

export function toPerson(user: { id: string; name: string; image: string | null }): PersonDTO {
  return { id: user.id, name: user.name, image: user.image };
}

export const personSelect = { id: true, name: true, image: true } as const;
