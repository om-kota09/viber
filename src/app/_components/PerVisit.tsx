import { connection } from "next/server";
import { Suspense } from "react";

async function WaitForVisit() {
  await connection();
  return null;
}

/**
 * Put on a page whose title depends on its link (generateMetadata reading
 * searchParams): the title is then worked out per visit, while the rest of
 * the page stays prerendered.
 */
export default function PerVisit() {
  return (
    <Suspense>
      <WaitForVisit />
    </Suspense>
  );
}
