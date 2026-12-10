import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { profileInput } from "@/shared/contracts";
import { usersService } from "@/server/modules/users/users.service";

export const PATCH = withErrors(async (req) => {
  const viewer = await requireViewer();
  await usersService.updateProfile(await parseBody(req, profileInput), viewer);
  return ok({ ok: true });
});
