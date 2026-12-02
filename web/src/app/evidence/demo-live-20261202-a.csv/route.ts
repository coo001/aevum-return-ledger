import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export const dynamic = "force-static";

export async function GET() {
  const filename = "demo-live-20261202-a.csv";
  const csv = await readFile(resolve(process.cwd(), "../evidence", filename), "utf8");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
