import { fail, ok, readJson } from "@/lib/http";
import { updateProject } from "@/lib/warehouse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    return ok(updateProject(id, await readJson(req)));
  } catch (error) {
    return fail(error);
  }
}
