import { fail, ok, readJson } from "@/lib/http";
import { createProject, listProjects } from "@/lib/warehouse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    return ok({ projects: listProjects() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: Request) {
  try {
    return ok(createProject(await readJson(req)), 201);
  } catch (error) {
    return fail(error);
  }
}
