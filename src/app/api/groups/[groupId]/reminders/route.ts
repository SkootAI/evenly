import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { reminderInput } from "@/shared/contracts";
import { remindersService } from "@/server/modules/reminders/reminders.service";

type Ctx = { params: Promise<{ groupId: string }> };

/** Emails someone who owes the viewer in this group a reminder to settle up. */
export const POST = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  const { toUserId } = await parseBody(req, reminderInput);
  return ok(await remindersService.nudge((await params).groupId, toUserId, viewer));
});
