import { ImageResponse } from "next/og";
import PlaylistCardImage from "@/app/_components/PlaylistCardImage";
import { CARD_BODY_LIMIT, CARD_HEIGHT, CARD_WIDTH, parsePlaylistCard } from "@/lib/playlistCard";

/**
 * A picture that takes longer than this to draw is given up on, so a request can't hold the server.
 * The first picture after a cold start loads the drawing engine and fonts, which took over 2 s on a
 * busy laptop, so the limit leaves room for that.
 */
const RENDER_LIMIT_MS = 8000;

const NO_STORE = { "Cache-Control": "no-store" };

function refuse(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/** Rejects once the time is up, unless the work finished first. */
function withinTime<T>(work: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Took over ${milliseconds} ms`)), milliseconds);
  });
  return Promise.race([work, timeUp]).finally(() => clearTimeout(timer));
}

/**
 * "Share as image": draws the playlist sent (its title, first songs with their fit, its energy
 * line) as a 1080×1350 PNG to post or send. Only names and numbers are accepted (see
 * parsePlaylistCard), so the picture can't be made to show a link or someone else's image.
 */
export async function POST(request: Request) {
  const tooMuch = "That's too much to put in one picture.";
  // Turned away before it's read, when the request says how big it is.
  if (Number(request.headers.get("content-length")) > CARD_BODY_LIMIT) return refuse(tooMuch, 400);
  const text = await request.text();
  if (text.length > CARD_BODY_LIMIT) return refuse(tooMuch, 400);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse("Send the playlist as JSON.", 400);
  }
  const card = parsePlaylistCard(body);
  if (!card) return refuse("Send a title and 1 to 12 songs, with names only and fits from 0 to 1.", 400);

  const drawing = <PlaylistCardImage card={card} />;
  try {
    // ImageResponse draws as its body is read, so reading it here is what the time limit covers,
    // and a drawing that fails is answered with an error rather than a broken picture.
    const image = new ImageResponse(drawing, { width: CARD_WIDTH, height: CARD_HEIGHT });
    const png = await withinTime(image.arrayBuffer(), RENDER_LIMIT_MS);
    return new Response(png, { headers: { "Content-Type": "image/png", ...NO_STORE } });
  } catch (error) {
    console.error("Playlist picture failed:", error instanceof Error ? error.message : error);
    return refuse("Couldn't make the picture right now. Try again.", 500);
  }
}
