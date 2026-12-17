import type { Metadata } from "next";
import Link from "next/link";
import { syncSettings } from "@/lib/syncSettings";
import PageHeader from "../_components/PageHeader";
import styles from "../ui.module.css";

export const metadata: Metadata = { title: "How it works · Viber" };

/** What each fit label means, in the same steps as fitScoreFor and fitLabelFor in recommend.ts. */
const FIT_SCALE = [
  { evidence: "1 source", score: "50%", label: "Exploratory pick", meaning: "One listener connected it. Worth a try." },
  { evidence: "2 sources", score: "75%", label: "Good fit", meaning: "Two people independently agree." },
  { evidence: "3 or more", score: "88% and up", label: "Strong fit", meaning: "Lots of listeners put it here." },
];

export default function HowItWorksPage() {
  // Sign-in sync is only mentioned where this deployment offers it.
  const syncOffered = syncSettings() !== null;
  return (
    <main className={styles.page}>
      <PageHeader title="How Viber works">
        Viber doesn&apos;t guess. Every song comes from real listeners and what they actually play.
      </PageHeader>

      <article className={styles.prose}>
        <h2>Where the songs come from</h2>
        <p>
          All music data and the 30-second previews come from <a href="https://www.deezer.com">Deezer</a>,
          a free music catalogue. Each page uses a different signal:
        </p>
        <ul>
          <li>
            <strong>Vibe:</strong> Viber reads up to 15 playlists that listeners named after your words,
            like “late night drive”. A song that many different people put in such a playlist fits the
            vibe. Copies of one playlist count once, and playlists named for your whole vibe count more
            than ones that match a single word. If nobody has named a playlist after your exact words
            (“songs for a late night drive in the rain”), Viber tries shorter versions of them (“late
            night drive rain”) and says which one it used. Not sure what to type? Tap what you&apos;re doing and how
            you feel, and Viber writes the vibe in the short words people use in playlist names.
          </li>
          <li>
            <strong>Songs and Artists:</strong> Deezer knows what listeners of an artist also play, and
            which artists are related. A song that several of your picks point to comes first; after
            that, your picks take turns so none of them takes over. Add a vibe under “…but make it”
            and songs that fit both your picks and that vibe go first; if nothing fits, Viber says
            so instead of pretending.
          </li>
          <li>
            <strong>Genres:</strong> the genre&apos;s Deezer chart (what&apos;s big in it now) plus
            listener playlists named after the genre. Songs on both rank highest.
          </li>
        </ul>

        <h2 id="fit-score">What the fit score means</h2>
        <p>
          Each listener playlist, artist radio, related artist or chart that points to a song is one
          source. Every source halves the doubt that the song fits:
        </p>
        {/* Its own scrolling box, so a narrow phone or large text scrolls the table, not the page. */}
        <div className={styles.fitTableScroll} role="region" aria-label="Fit score scale" tabIndex={0}>
          <table className={styles.fitTable}>
            <thead>
              <tr>
                <th scope="col">Points to it</th>
                <th scope="col">Score</th>
                <th scope="col">Label</th>
                <th scope="col">In plain words</th>
              </tr>
            </thead>
            <tbody>
              {FIT_SCALE.map((row) => (
                <tr key={row.label}>
                  <td>{row.evidence}</td>
                  <td>{row.score}</td>
                  <td>{row.label}</td>
                  <td>{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          On a vibe or genre playlist, each song says how many of the listener playlists it turned up
          in, like &ldquo;in 5 of 15 listener playlists&rdquo;, and why it was picked. Its{" "}
          <strong>More</strong> button names up to three of those playlists, under Found in. Tap a
          name to open that playlist on Deezer and check for yourself. <strong>Why these songs?</strong>{" "}
          under the playlist&apos;s title shows every song against every playlist in one grid.
        </p>

        <h2>Like, Dislike, Trash and Swap</h2>
        <ul>
          <li>
            <strong>Like / Dislike</strong> are shared by everyone using this Viber. They move a song
            (and a little, its artist) up or down in future playlists, by at most about three
            playlists&apos; worth, so a few clicks can&apos;t bury or crown a song. They change the order,
            never the fit score.
          </li>
          <li>
            Under a song&apos;s <strong>More</strong>, <strong>Trash</strong> swaps in the next-best
            song and counts as a dislike, and <strong>Swap for another</strong> swaps without voting.
          </li>
          <li>
            <strong>Pin</strong> (also under More) the songs you want to keep, and a <strong>New picks</strong> button
            appears beside Shuffle. It swaps every other song for the next-best ones, leaving pinned songs where they are. Songs swapped
            out go to the back of the line, so pressing again keeps finding songs. Pins last until you
            make a new playlist or change its settings.
          </li>
          <li>
            Songs you&apos;ve disliked or trashed are also left out of <em>your</em> new playlists (this
            browser remembers them); the playlist says how many it left out.
          </li>
          <li>
            <strong>Tuned to your likes:</strong> in your new playlists, songs by artists you&apos;ve
            liked move up three places, and up to three more of their songs swap in for the lowest-ranked
            ones. Each says “Moved up”. It happens in your browser only, never changes a fit score, and
            Turn off under the playlist&apos;s title puts the usual order back.
          </li>
          <li>Each visitor can vote up to 30 times a minute, so a script can&apos;t flood the votes.</li>
        </ul>

        <h2>Listening and sharing</h2>
        <p>
          Copy link, Copy song list, Download CSV, Download M3U and Export to a music app sit under{" "}
          <strong>Share &amp; export</strong>, beside Save playlist.
        </p>
        <ul>
          <li>
            <strong>Play all</strong> plays every song&apos;s 30-second preview in order (
            <strong>Shuffle</strong> in a random one);{" "}
            <strong>＋ Add 10 more songs</strong> grows a playlist up to about 60 songs.
          </li>
          <li>
            While a preview plays, a bar at the bottom shows it with Pause, Stop and (during Play all)
            Previous and Next. Drag along its bottom edge to jump within the song. On phones it also
            shows on the lock screen, so headphone buttons work too.
          </li>
          <li>
            <strong>Open in</strong>, under a song&apos;s More, opens its search page on Spotify, Apple Music or
            YouTube Music, where you can add it to your library.
          </li>
          <li>
            <strong>Export to a music app</strong> copies the whole playlist and links to TuneMyMusic,
            a free site (not part of Viber) that makes it a playlist on Spotify, Apple Music or
            YouTube Music. You paste the songs there and sign in to your music app on TuneMyMusic;
            Viber never sees that sign-in. It matches songs by name, so a few may not be found.
          </li>
          <li>
            <strong>Copy link</strong> shares a playlist, with its Tune it settings. Whoever opens it
            gets it made fresh, so a few songs may differ.
          </li>
          <li>
            <strong>Copy song list</strong> copies the songs as text, to paste into a message, notes or
            a music app.
          </li>
          <li>
            <strong>Download CSV</strong> saves the songs (title, artist and album) as a file that
            opens in Excel, Google Sheets or Numbers.
          </li>
          <li>
            <strong>Download M3U</strong> saves the playlist as an M3U file, the playlist format
            that playlist-transfer sites and many music players read. Each song is listed by artist,
            title and length, with a link to its Deezer page; the file holds no music itself.
          </li>
        </ul>

        <h2>Tune it</h2>
        <p>
          Every playlist page has a Tune it panel for era, popularity, feel, genres to skip, artists
          to block, keeping just one genre, clean lyrics only, and originals only (no remixes, live,
          sped-up or slowed versions, judged from the song&apos;s title and Nightcore channels, so a
          version named only by its album can slip through). A change remakes the playlist on screen right away. Era, one genre and
          skipped genres check each song&apos;s album, so they take a few extra seconds, and a classic
          on a later compilation counts as the compilation&apos;s year.
        </p>
        <p>
          <strong>Clean lyrics only</strong> leaves out songs Deezer marks as explicit. About 1 song in
          20 has no rating on Deezer; those stay in, since most are fine (classical, kids&apos; songs,
          old soul), so a few with strong language can slip through. It isn&apos;t a guarantee.
        </p>
        <p>
          <strong>Popularity</strong> splits the songs Viber found at the middle of how much
          they&apos;re played on Deezer: Well-known hits keeps the more-played half, Deep cuts the
          less-played half. Both still go best fit first, though deep cuts often have lower fit scores,
          since fewer listeners have filed them anywhere.
        </p>
        <p>
          <strong>Feel</strong> (Upbeat, Calm, Happy, Sad, Danceable or Acoustic) keeps the half of the songs
          that sound most that way, still best fit first. How energetic, happy, danceable and acoustic
          each song sounds
          comes from <a href="https://reccobeats.com">ReccoBeats</a>, a free music analysis service. It
          knows about 9 in 10 songs; the ones it doesn&apos;t know stay in. On Songs, Artists and
          Genres playlists, Viber first asks Deezer for the codes of the best 30 songs, which adds a
          second or two; songs added later with Add 10 more may not all lean that way.
        </p>
        <p>
          Under any playlist, <strong>Refine it</strong> takes the same settings in plain words, like
          “no rap, only 2000s, clean”, “deep cuts”, “more upbeat”, “calmer”, “only rock”, “no
          remixes” or “no Drake”, and says exactly what it applied. Anything it doesn&apos;t understand
          (such as “more like a movie”) it tells you rather than guessing. When this copy of Viber
          has a key for Claude, Anthropic&apos;s AI model, Claude reads the words first, picking only
          from those same settings, and the note ends “Understood by Claude.” Otherwise, or if
          Claude is slow, busy or unsure, word rules read them as before.
        </p>
        <p>
          It also takes which songs to keep, like “keep the first 5, replace the rest”, “swap songs
          4-6”, “keep songs 3 and 7” or “replace the second half”. Those swap only the songs you
          didn&apos;t keep (pinned songs stay too), without remaking the playlist, and Undo puts them
          back.
        </p>
        <p>
          “Make it build” (or “start slow and build”, “calm to hype”) puts the same songs in order from
          calmest to most energetic, and “wind down” (or “end calm”, “start strong”) does the
          reverse. “Peak in the middle” (or “build up then wind down”) starts and ends calm with the
          most energetic songs halfway through. “160 bpm” or “for running” (160 BPM) keeps the songs
          whose beat is within 8 BPM of that pace, or of half or double it (an 80 BPM song keeps
          step with 160 steps a minute), and swaps the rest for the next-best songs that are.
          Songs whose tempo ReccoBeats doesn&apos;t know are swapped too, since they could break
          the pace; pinned songs always stay. How energetic a song is comes from ReccoBeats, the same as Feel; songs it
          doesn&apos;t know go at the end, and the note says how many.
        </p>
        <p>
          “Why these songs?” under a playlist&apos;s title opens a short account of how it was made:
          how many listener playlists Viber looked through, the most shared song, how many strong,
          good and exploratory fits there are, and which of Tune it, Feel, your dislikes and your
          likes changed the picks. It only mentions the steps that really happened.
        </p>

        <h2>What stays private</h2>
        <p>
          Your <Link href="/liked">liked songs</Link> and <Link href="/saved">saved playlists</Link> stay
          in this browser{syncOffered && " unless you choose to sign in"}; Viber&apos;s own server never keeps a
          list of them. It only sees the songs a
          playlist is made from when you ask for one (like your 5 newest likes, for “Make a playlist
          from my likes”), and it counts votes by song and artist only, not by who voted. To stop vote spam it also counts how fast each visitor votes, using a scrambled
          (one-way) version of their network address that it deletes after two minutes. With a Feel
          picked, the server sends ReccoBeats the standard codes of the songs it found, and nothing
          about you.
        </p>
        <p>
          Since they live in this browser, clearing its data or switching to another device leaves
          them behind. <strong>Back up or move your library</strong>, at the bottom of Liked songs
          and Saved, downloads them as a file and restores that file in any browser. The file stays
          on your device; Viber never receives it.
        </p>
        {syncOffered && (
          <p>
            Signing in is optional, with a link emailed to you (no password). If you do, your likes, dislikes and
            saved playlists are also stored in Viber&apos;s Supabase Postgres database with your email address, so
            they follow you to other devices. Row-level security means each account can only read and change its
            own rows. Changes still land in this browser first, so Viber works the same offline; signing out leaves
            this browser&apos;s copy where it is.
          </p>
        )}
        <p>
          To see whether Viber is useful, it also counts what people do: a visit, a playlist made, a
          save, a copied link, an export, a like or dislike. Each count goes with a random id this
          browser made up, scrambled again on the server, so Viber can tell a returning visitor from a
          new one without knowing who either is. Nothing else is sent: not the vibe you typed, the
          songs or your network address. Each day&apos;s counts are deleted after 120 days; only the day
          each scrambled id was first seen is kept. The server also notes how long each playlist took to
          make, as times only (no id, no vibe), keeping a few hundred a day for 35 days. If your browser
          sends Global Privacy Control or Do Not Track, Viber counts nothing at all.
        </p>

        <h2>What it can&apos;t do (yet)</h2>
        <ul>
          <li>
            Deezer can&apos;t compare two songs directly, so Songs and Artists match by artist, not by how
            each song sounds.
          </li>
          <li>
            Viber doesn&apos;t read lyrics. Apart from Feel, which uses ReccoBeats&apos; measurements
            of each song, it only knows what listeners do.
          </li>
          <li>
            Viber can&apos;t add a playlist to your music app by itself; Export to a music app hands
            the songs to TuneMyMusic, which does.
          </li>
        </ul>
      </article>
    </main>
  );
}
