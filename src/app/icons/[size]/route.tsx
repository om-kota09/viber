import { appIcon } from "../../_components/appIcon";

/** The install icons the manifest lists (/icons/192, /icons/512); phones need both sizes. */
const INSTALL_ICON_SIZES = [192, 512];

export function generateStaticParams() {
  return INSTALL_ICON_SIZES.map((size) => ({ size: String(size) }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!INSTALL_ICON_SIZES.includes(size)) {
    return new Response("Not found", { status: 404 });
  }
  return appIcon(size, { padded: true });
}
