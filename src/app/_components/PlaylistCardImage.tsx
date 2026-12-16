import { energyPoints, lineRuns } from "@/lib/energyShape";
import { CARD_SHOWN_SONGS, cardColors, cardSummary, type PlaylistCard } from "@/lib/playlistCard";
import { BRAND_GRADIENT } from "./appIcon";
import { ViberMark } from "./ViberMark";

// Drawn by ImageResponse (Satori), which only knows flexbox and inline styles, can't read the
// page's CSS variables, and needs display: flex on every element with more than one child.

const PADDING = 72;
const LINE_WIDTH = 1080 - PADDING * 2;
const LINE_HEIGHT = 80;
/** Room around the energy line so its dots aren't cut in half at the edges. */
const DOT_RADIUS = 8;

/** One line of text that ends in "…" rather than wrapping. */
const ONE_LINE = { display: "block", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" } as const;

/** The playlist's energy from first song to last, as the header draws it: gaps where unmeasured. */
function EnergyLine({ energy }: { energy: (number | null)[] }) {
  const points = energyPoints(energy.map((value) => (value === null ? null : { energy: value })));
  const at = (point: { x: number; y: number }) => ({
    x: DOT_RADIUS + point.x * (LINE_WIDTH - DOT_RADIUS * 2),
    y: DOT_RADIUS + point.y * (LINE_HEIGHT - DOT_RADIUS * 2),
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 32 }}>
      <div style={{ fontSize: 28, opacity: 0.85 }}>Energy, first song to last</div>
      <svg width={LINE_WIDTH} height={LINE_HEIGHT} viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`} style={{ marginTop: 12 }}>
        {lineRuns(points).map((run, index) => (
          <polyline
            key={index}
            points={run.map((point) => `${at(point).x},${at(point).y}`).join(" ")}
            fill="none"
            stroke="white"
            strokeWidth={5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {points.map((point, index) => (
          <circle
            key={index}
            cx={at(point).x}
            cy={at(point).y}
            r={point.measured ? DOT_RADIUS : DOT_RADIUS - 2}
            fill={point.measured ? "white" : "none"}
            stroke="white"
            strokeWidth={point.measured ? 0 : 3}
          />
        ))}
      </svg>
    </div>
  );
}

/** Long titles get smaller type, so even 120 characters leave room for the songs. */
function titleSize(title: string): number {
  if (title.length <= 22) return 80;
  if (title.length <= 48) return 64;
  return 48;
}

/** The picture Share as image makes: title, summary, energy line and first songs with their fit. */
export default function PlaylistCardImage({ card }: { card: PlaylistCard }) {
  const shown = card.songs.slice(0, CARD_SHOWN_SONGS);
  const more = card.songCount - shown.length;
  const [top, bottom] = card.hue === undefined ? [] : cardColors(card.hue);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: PADDING,
        background: top ? `linear-gradient(160deg, ${top}, ${bottom})` : BRAND_GRADIENT,
        color: "white",
      }}
    >
      <div style={{ display: "flex", fontSize: titleSize(card.title), lineHeight: 1.1, letterSpacing: -1 }}>
        {card.title}
      </div>
      <div style={{ marginTop: 20, fontSize: 36, opacity: 0.9 }}>{cardSummary(card)}</div>
      {card.energy && <EnergyLine energy={card.energy} />}
      <div style={{ display: "flex", flexDirection: "column", marginTop: 36, gap: 12 }}>
        {shown.map((song, index) => (
          <div key={index} style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div style={{ width: 44, fontSize: 30, opacity: 0.75, justifyContent: "flex-end" }}>{String(index + 1)}</div>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
              <div style={{ ...ONE_LINE, fontSize: 34 }}>{song.title}</div>
              <div style={{ ...ONE_LINE, fontSize: 28, opacity: 0.85 }}>{song.artist}</div>
            </div>
            {song.fit !== undefined && <div style={{ fontSize: 34 }}>{`${Math.round(song.fit * 100)}%`}</div>}
          </div>
        ))}
        {more > 0 && <div style={{ marginLeft: 68, fontSize: 28, opacity: 0.85 }}>{`and ${more} more`}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: "auto", fontSize: 30 }}>
        <ViberMark size={44} />
        <div>made with Viber · viberapp.vercel.app</div>
      </div>
    </div>
  );
}
