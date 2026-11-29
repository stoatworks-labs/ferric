# ferric

> **AI-assisted project.** This codebase was created with [Claude](https://claude.com/claude-code)
> (Anthropic), directed and reviewed by a human author. It's been run in
> Resolume Arena 7.27.1 on macOS and on Windows (see [Status](#status) for
> what that does and doesn't cover). As of v0.2.1 it has also been loaded in
> Arena 7.29 on macOS, where every preset in Resolume's own menu is listed and
> recalls exactly the values it should; that check sets values and reads them
> back rather than looking at the picture. v0.2.1 on Windows: in Arena 7.27.1 in a virtual machine with no graphics card, the CI build loads with all 34 controls as they should be, draws, and lists all eleven presets, each recalling exactly.
> The OpenFX build, new in v0.2.0,
> has been run in DaVinci Resolve Studio 21.1 on macOS as a Fusion tool, where it
> matches the test host to within one code value; no other OpenFX host has
> loaded it.

Put the picture on tape.

Ferric treats the video signal the way a cassette deck treats an audio one. A
transport that's never quite steady pulls it past the head, so the image leans,
waves and tears in time; the oxide adds its own hiss and loses contact here and
there; and the consumer sliding-band noise reduction that hid one under the other
is in there too, with both ends of it under your control, which is where the
interesting damage lives.

It's an FFGL effect for **Resolume Arena and Avenue**, and the same effect as an
OpenFX plugin for **DaVinci Resolve, Vegas, Nuke and Natron** (see
[OpenFX](#openfx--resolve-vegas-nuke-natron) for what is and isn't the same).

**Video:** [What it does, in 50 seconds](https://www.youtube.com/watch?v=PccB5tL7rsQ)

**Try it in a browser:** [ferric-demo.stoatworks-labs.com](https://ferric-demo.stoatworks-labs.com/)
is the plugin's own shaders over a JavaScript port of its CPU half, on generated
clips or your own. It's a demo, not the plugin, and there's no audio in it (see
[the browser demo](#the-browser-demo)).

The [project page](https://stoatworks-labs.com/software/ferric/) has the downloads, the [user guide](https://stoatworks-labs.com/software/ferric/guide/) and the video.

![The transport at work, with Show Trace on](docs/hero.png)

*Show Trace on: the green plot is the error signal down the picture, the same
shape the image is being torn by, with the audio meters and a seven-segment
readout of weighted wow and flutter underneath.*

<!-- downloads:start -->

## Download

**[v0.2.1](https://github.com/stoatworks-labs/ferric/releases/tag/v0.2.1)** — prebuilt for macOS, Windows and Linux. Pick your platform:

<details>
<summary><b>macOS</b> — Universal (Apple Silicon + Intel)</summary>

| Build | Download | Size |
| --- | --- | --- |
| Universal (Apple Silicon + Intel) · .dmg disk image | [`ferric-0.2.1-macos-universal.dmg`](https://github.com/stoatworks-labs/ferric/releases/download/v0.2.1/ferric-0.2.1-macos-universal.dmg) | 282 KB |
| Universal (Apple Silicon + Intel) · .zip archive | [`ferric-macos-universal.zip`](https://github.com/stoatworks-labs/ferric/releases/latest/download/ferric-macos-universal.zip) | 233 KB |
| Universal (Apple Silicon + Intel) · .zip archive (OpenFX — Resolve, Vegas, Nuke) | [`ferric-ofx-macos-universal.zip`](https://github.com/stoatworks-labs/ferric/releases/latest/download/ferric-ofx-macos-universal.zip) | 258 KB |

</details>

<details>
<summary><b>Windows</b> — x64</summary>

| Build | Download | Size |
| --- | --- | --- |
| x64 · .exe installer | [`ferric-0.2.1-windows-x86_64-setup.exe`](https://github.com/stoatworks-labs/ferric/releases/download/v0.2.1/ferric-0.2.1-windows-x86_64-setup.exe) | 275 KB |
| x64 · .zip archive | [`ferric-windows-x86_64.zip`](https://github.com/stoatworks-labs/ferric/releases/latest/download/ferric-windows-x86_64.zip) | 148 KB |
| x64 · .zip archive (OpenFX — Resolve, Vegas, Nuke) | [`ferric-ofx-windows-x86_64.zip`](https://github.com/stoatworks-labs/ferric/releases/latest/download/ferric-ofx-windows-x86_64.zip) | 78 KB |

</details>

<details>
<summary><b>Linux</b> — x64</summary>

| Build | Download | Size |
| --- | --- | --- |
| x64 · .zip archive (OpenFX — Resolve, Vegas, Nuke) | [`ferric-ofx-linux-x86_64.zip`](https://github.com/stoatworks-labs/ferric/releases/latest/download/ferric-ofx-linux-x86_64.zip) | 717 KB |

</details>

All builds, checksums and release notes: [github.com/stoatworks-labs/ferric/releases](https://github.com/stoatworks-labs/ferric/releases).

macOS builds are signed and notarised and open normally. The Windows builds are unsigned, so SmartScreen warns once.

<!-- downloads:end -->

## The two ideas

**Wow and flutter is a timing error, and a picture read off tape is a signal with
a clock.** Every pixel gets a tape time, and one error signal is evaluated there.
Nothing else. Wow leans the whole frame; flutter draws a travelling wave down it
that *scrolls* between frames, because the clock moved; scrape flutter bands it
finely. And because tape time varies along the line as well as down the picture,
lines stretch rather than just shifting, which is what real time-base error
does.

**Noise reduction is a round trip through a medium, and every artefact anybody
recognises is the two ends disagreeing.** So the chain here is the real chain, in
the real order:

    input → encode → [ tape: time-base error, hiss, dropouts ] → decode → out

The hiss gets bent once where the picture gets bent twice. Which means:

- **Decode with nothing encoded** and the picture goes dull and starts breathing:
  fine detail cut on the assumption it was boosted, by an amount that follows the
  picture's own content.
- **Encode with nothing decoding** and it goes hard and glassy, edges screaming.
- **Mistrack the levels** and the round trip cancels at some brightnesses and not
  others, so detail pumps as the shot changes. This is a tape recorded on one deck
  and played on another, and it's the control most worth reaching for.

The processing is **one-dimensional and horizontal**, because tape has one
frequency axis and it lands on the picture as the scan direction. Vertical edges
pump; horizontal ones sit perfectly still. That asymmetry is the effect rather
than a shortcut (see [`source/Compander.h`](source/Compander.h)).

## Controls

**Transport:** Machine (Cassette, Reel to Reel, Video Head, Failing), Wow, Wow
Rate, Flutter, Flutter Rate, Scrape, Drift, Tape Speed, Amount, Vertical.

**Tape:** Hiss, Dropouts, Head Wear.

**Noise Reduction:** NR Type (Off, Type B, Type C), NR Mode (Encode + Decode,
Decode Only, Encode Only), Mistracking, NR Strength.

**Reaction:** an audio input, Sync, Beat Depth, Beat Decay, Division, Level
Depth, Band Depth, Route. A beat puts a sharp excursion straight into the error
signal (the belt slipping) rather than modulating something already running,
because only the first of those reads as mechanical. Level hands the transport's
own wow and flutter over to the music. Band energy pushes the decoder off level,
so the noise reduction breathes with the mix.

Every reactive depth defaults to zero, so dropped on a layer with nothing routed
this is an ordinary manual tape emulation and behaves like one.

From v0.2.1 the reaction falls away as it should in Resolume. Level Depth, Band
Depth and the band half of Beat Depth followed the music up but dropped
instantly when it got quieter, because Resolume draws each frame several times
and every draw after the first applied a whole release; the release was also
timed a frame behind. The fall of about 150 ms now happens.

**Output:** Show Trace, Mix.

### Tape Speed, and the honest bit

A real 625-line picture scans at 15625 lines per second, and at that rate
audio-band flutter is a *constant* across the whole frame: no vertical structure,
no travelling wave, no tearing. Audio wow and flutter and video time-base error
aren't the same phenomenon and don't live in the same band.

So this plugin doesn't pretend they do. It does what it says on the tin, running
a picture through a **cassette transport**, and a cassette transport doesn't scan
at 15625 lines a second. `Tape Speed` is that fiction, out in the open: from about
two milliseconds of tape per picture, where the frame is rigid and only wow
survives, to about two seconds, where a single flutter cycle spans a few scanlines
and the image comes apart into ribbons.

### Show Trace

Draws the error signal as a function of position down the picture (the actual
quantity being applied) on a graticule marked at ±0.5 and ±1.0, with the five
band and beat meters underneath and a seven-segment readout of the weighted
wow-and-flutter figure.

That figure is measured the way a real meter measures it: the error is sampled at
2 kHz for four seconds, run through a DIN 45507 weighting curve, and the RMS of
the settled part is taken. The unit is a percentage of **one line period** rather
than of nominal tape speed, because there's no tape speed here to be a percentage
of. Expect readings an order or two worse than any deck ever shipped. That's
rather the point of an effect.

### Clips with alpha

From v0.2.1 Ferric adds no light to transparent areas. On a keyed or
transparent clip, hiss used to show as grain over the clear parts, dropouts drew
white streaks across them, and Head Wear left a halo outside the edges. The
grain and the dropouts now scale with the clip's coverage, in Resolume and in
the OpenFX hosts, and Head Wear softens the matte's edge along the scan with the
picture. Opaque clips render exactly as before, to the byte.

One thing isn't fixed: with NR Type B or C, the noise reduction rings slightly
across a hard matte edge, at most 11/255 on about 200 of 51,000 transparent
pixels in the test.

## Presets

Clean Deck, Compact Cassette, Chewed Tape, Undecoded, Wrong Deck, Head Clog,
Ribbons, Beat Slip, Breathing.

Seven leave every reactive depth at zero, so a preset picked with nothing routed
still behaves. The two that don't have it in their names, and those two are
Resolume-only, because the OpenFX build has no audio to react to.

### Presets in Resolume's preset menu

From v0.2.1 Resolume's own preset menu (the dropdown at the top of the effect's
panel) has eleven: the nine above, which also set the Preset control so the two
agree, plus two the control doesn't have. Both react to the music, so route
audio to them:

- **Level Wow**: a cassette whose wow and flutter follow the music's level.
- **Kick Slip**: a failing deck that slips on the beat, with Type B decoding
  breathing with the band energy.

There's nothing to install: the first time Arena or Avenue loads Ferric, it
writes them into `Documents/Resolume Arena/Presets/Video Effects/SW Ferric/`
(Avenue's own folder in Avenue) before Resolume reads that folder. Loaded
anywhere but Resolume, it writes nothing. They leave Mix, Show Trace, the Audio
routing, Beat Decay, Division, Route and Arena's own Opacity alone. Ferric only
replaces a preset it wrote and you haven't changed: edit one and yours stays,
delete one and it stays gone. Delete the folder to get them all back, or set
`STOATWORKS_ARENA_PRESETS=off` to stop it writing anything.

## OpenFX — Resolve, Vegas, Nuke, Natron

The same effect also builds as an OpenFX plugin, for DaVinci Resolve, Vegas
Pro, Nuke and Natron, though it's only been run in one of them, Resolve, as a
Fusion tool on macOS; see [Status](#status). It's a CPU render of the same three
passes: the transport, the compander, every control curve and the preset table are
the same C++ the Resolume build runs, and the per-pixel stage is a line-for-line
C++ mirror of the GLSL, tested against it. The two agree to within one code value
in 8 bits, at defaults, across every stage and at every preset the OpenFX menu
offers.

It ships from **v0.2.0**: each release carries `ferric-ofx-macos-universal.zip`,
`ferric-ofx-windows-x86_64.zip` and `ferric-ofx-linux-x86_64.zip`. Grab the one
for your platform from the
[releases page](https://github.com/stoatworks-labs/ferric/releases) and copy
`Ferric.ofx.bundle` into the standard OpenFX folder, then restart the host:

```
macOS    /Library/OFX/Plugins/
Windows  C:\Program Files\Common Files\OFX\Plugins\
Linux    /usr/OFX/Plugins/
```

It shows up as **Ferric** under **Stoatworks**.

**What's different from the Resolume build, and why:**

- **No Reaction group.** OpenFX gives a plugin no audio and no tempo, so the
  audio input, Sync, Beat Depth, Beat Decay, Division, Level Depth, Band Depth
  and Route aren't there at all, rather than there and dead. What's left is the
  manual transport, which is what the Resolume build is with nothing routed.
- **Two fewer presets.** Beat Slip and Breathing are built on the reaction, so
  they're left out of the OpenFX menu rather than offered as a quieter picture
  under the same name. The other seven are identical in both builds.
- **The hiss and the dropouts move with the frame's time.** The Resolume build
  integrates them over frame deltas so a stalled host doesn't jump the grain;
  an OpenFX host renders frames out of order and alone, so here they're
  `time × rate`. The transport was already a function of time in both. So every
  frame is a pure function of its own time: scrub anywhere and it renders the
  same as playing up to it.
- **Resolve's Fusion page reports the frame rate on the effect but not on its
  clips; the plugin reads the effect's, and assumes 24 fps only where a host
  reports none.** So the wow, flutter, drift, hiss and dropouts follow the
  timeline's real rate in Fusion too, as they do on Resolve's Edit page and in
  other hosts; a host that reports no rate anywhere runs them as if the
  timeline were 24 fps.
- **Show Trace's meters read zero**, for the same reason as the first point.
  The plot and the weighted readout are the same.
- **It costs CPU, not GPU.** About 30 ms a frame at 1080p on 8 threads of an
  M4 Max with Type C and dropouts running (15 ms at the defaults), against
  0.3 ms on the GPU in Resolume.

## Build

You'll need CMake 3.15+, a C++17 compiler, and the FFGL SDK submodule.

```bash
git clone --recursive https://github.com/stoatworks-labs/ferric
cd ferric
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
cmake --install build     # drops the bundle into Resolume's Extra Effects folder
```

macOS builds are universal (Apple Silicon + Intel) by default. The same build
makes `build/Ferric.ofx.bundle`; `-DBUILD_OFX=OFF` skips it, and
`-DFERRIC_BUILD_FFGL=OFF` builds the OpenFX plugin on its own with nothing but a
compiler (no FFGL SDK and no GLEW), which is how the Linux release job builds
it.

## Status

**What's verified, and how.** `tools/verify.sh` runs 40 checks against a clean
universal build of both plugins (one, the Fusion check below, needs a test host
with `--quirks` and skips without one, and one, the Arena preset XML, needs the
stoatworks-backend checkout and skips without it); two of them are the browser
demo's and two are Resolume's preset menu. They drive the real plugin class through the
real FFGL sequence in a headless OpenGL 4.1 core context, the built bundle is
loaded through `plugMain` the way a host loads it, and the built OpenFX bundle
is loaded and rendered by `ofxprobe` (resolume-ofx-bridge's test host).

| check | what it establishes |
|---|---|
| `--tbe` | the GLSL error signal matches the C++ to 1.9e-5 over 6400 points — and a deliberately detuned transport **fails**, so the check can fail |
| `--identity` | neutral settings return the picture bit-exactly |
| `--roundtrip` | encode into decode cancels to 0.72 rms (Type B) and 1.31 (Type C) |
| `--denoise` | decoding really lowers the noise floor, and Type C's advantage grows as the material gets quieter |
| `--scan` | the compander moves vertical detail by 9.996 rms and horizontal detail by 0.000 |
| `--nr` | the GLSL gain law matches the C++ to 2e-7 |
| `--clock` | a milliseconds host and a seconds host render identical frames |
| `--repeat` | every frame drawn three times at the same time, as Resolume draws it, gives the same audio envelope and the same picture as drawing it once, and the envelope's fall follows the ~150 ms release over uneven frames (on the old code the two envelopes were 0.7165 apart) |
| `--transparent` | on a card with a matte, hiss, dropouts and head wear leave every transparent pixel without colour, on the GPU and in the OpenFX build's CPU passes, and the hiss at half coverage is half as strong (premultiplied) as on the opaque grey |
| `--drive`, `--echo` | the reaction arithmetic and the factory-preset logic, with no GPU |
| `tools/sweep.py` | all 27 controls reach the picture |
| `--cpu` | the OpenFX build's CPU passes match the GPU to **1/255 worst, with not one pixel more than one code value out**, across 14 cases — and a deliberately detuned control misses by 222/255 |
| `tools/ofxcheck.py` | the built OpenFX bundle, loaded by `ofxprobe`, matches the FFGL plugin from the same input to **1/255 worst, no pixel past one code value** — 13 cases on the stock probe (its ramp, frame 0) and 14 on an extended build of it (the test card up to ten seconds into the clock, 8-bit and float), every OpenFX preset included. Controls miss by 222–251/255 |
| OpenFX bundle | universal, exports `OfxGetPlugin`, plist names its own binary, ad-hoc signs |
| Fusion (`--quirks fusion`) | under a test host that reports no frame rate at all — stricter than Resolve's Fusion page, which reports one on the effect though not on its clips — the plugin renders, and byte-identically to a host reporting 24 fps, in 9 configurations. The build before the fix fails there exactly as it did in Resolve |
| Arena presets | Resolume's preset menu still matches the Preset control (`tools/arena_presets_table.py --check`), and the compiled-in XML matches that (the preset kit's `build . --check`) |

Render cost is 0.34 ms/frame at 1080p and 0.70 ms at 4K, with Type C and dropouts
running, on Apple Silicon. The OpenFX build's CPU render of the same settings is
about 30 ms/frame at 1080p through the plugin on 8 threads (215 ms on one
thread for the passes alone).

### The browser demo

[ferric-demo.stoatworks-labs.com](https://ferric-demo.stoatworks-labs.com/) runs
the plugin's three GLSL passes in WebGL2, copied unedited (`demo/tools/check_shaders.py`
fails `verify.sh` if a character drifts), over a JavaScript port of the CPU half:
the frame's transport phases, every control's conversion, the compander's stage
table, the beat envelope and the weighted figure. The wobble isn't a random walk
or a seed in either; it's a function of the clock, as in the plugin.

- **No audio.** Audio, Level Depth, Band Depth and Route aren't on the page. With
  silence they change nothing at their defaults, so leaving them out is exact.
  Sync, Beat Depth, Beat Decay and Division are there, on the page's own 120 BPM,
  and a beat lurches by the plugin's floor for silence (0.35 of Beat Depth).
- **The port against the C++:** `demo/tools/crosscheck/crosscheck.sh` (in
  `verify.sh`) runs both over one scenario; 548,532 of 550,194 values are
  identical to the bit, and the rest are Apple's `powf` against JavaScript's in
  the last bit.
- **Frames against the plugin:** the page's renderer and `frtest --pipe` (the real
  class), test card, 640 × 360, 60 frames, same Mac: eight of nine cases have
  every pixel within one level of 255. Head Clog has 92.5% within one and none
  past three, because the Apple Silicon build fuses one multiply-add in the hiss
  width and the port, like the Intel build, doesn't.

### In Resolume

Verified in **Arena 7.27.1 rev 15990** on both platforms, the same host build on
each, so a difference between them is the plugin and not the host.

| | macOS | Windows |
|---|---|---|
| renderer | Apple M4 Max, GL 4.1 Metal 90.5 | Mesa llvmpipe, GL 4.5 Core |
| all three shader programs compile | yes | yes |
| parameters as the host reads them | 34, none truncated | 34, none truncated |
| dropdown elements complete | yes | yes |
| renders, trace overlay draws | yes | yes |
| weighted readout at identical settings | 3.43 | 3.43 |
| host clock unit detected | milliseconds | milliseconds |
| factory preset applies and holds | yes | yes |

The Windows run is the more interesting half: **llvmpipe is a completely
different GLSL compiler from Apple's**, so it catches shader source that only
ever compiled on one vendor's. It says nothing about NVIDIA or AMD driver
quirks, and nothing at all about performance.

Two things only a real host could establish:

- **Resolume sends `SetTime` in milliseconds**, confirmed, and on the macOS
  machine it was reading **499,217,238 ms**, which is 5.8 days of absolute clock.
  So the phase-wrapping in `Transport.h` matters from the *first frame* rather
  than twenty minutes in: a naive `float` of that number resolves to 0.03 s,
  which is a fifth of a whole picture's worth of tape.
- **The factory-preset override pattern works.** A preset applied through the
  API stuck across nine seconds of Resolume restating its own values, and a
  manual edit of a covered control released it back to Custom as it should. That's
  the bug that cost this fleet a shipped release, and `--echo` could only
  simulate it.

**v0.2.1 in Arena 7.29 on macOS:** every preset in Resolume's own menu is listed,
and adding Ferric with each one gives exactly the values it should
(`arena_presets.py check`, from stoatworks-backend/resolume-presets). That check
sets values and reads them back; it never looks at the picture. The audio-release
and transparency fixes are checked in the harness, not in Resolume. v0.2.1 on
Windows: in Arena 7.27.1 in a virtual machine with no graphics card, the CI build loads with all 34 controls as they should be, draws, and lists all eleven presets, each recalling exactly.

**What's still NOT verified.** No operator has dragged a slider. Every control
above was driven over the REST API, so inspector *layout* and feel are unjudged.
No NVIDIA or AMD driver has run it.

**The OpenFX build has been in one real host: DaVinci Resolve Studio 21.1 on
macOS, as a Fusion tool.** The first try, on 2026-10-03, failed: every frame
came back with an error, because Resolve's Fusion page reports no frame rate
on its clips and the plugin read a clip's unguarded. That's fixed. Every host
property is now read so that a missing one can't fail the render, and the
plugin goes on to the effect's rate, which Fusion does report. On 2026-10-04 the
fixed build **rendered in Resolve**: six 1080p frames (MediaIn → Ferric →
MediaOut, Wow 0.8, Flutter 0.6, Hiss 0.5) match the test host at 24 fps to
**1/255 worst**, with at most five pixels a frame differing at all. It hasn't been
checked on Resolve's Edit or Color page. Vegas, Nuke and Natron have never loaded
it. It's been loaded, described and rendered by `ofxprobe` and an extended build
of it, on macOS only: 8-bit and float RGBA, Filter and General contexts,
presets applied and released through the host's edit action, keyframed
controls, and isIdentity. Rendering a frame alone, after the frames before it, and
out of order all give byte-identical output. The Windows and Linux bundles are
built in CI; the Linux one is `dlopen`ed on Rocky 8 (the distro Resolve supports)
by the release workflow, and the Windows one has never been loaded by anything.
16-bit images, RGB-only clips and straight alpha go through the same
marshalling as the fleet's other OpenFX ports, but no host has delivered them
here. A proxy render scale isn't compensated for: the compander, head wear and
hiss work in render pixels, as they do in Resolume at a smaller composition
size, so a proxy preview looks coarser than the final render.

⚠️ During the Windows session Arena restarted once, at a point I couldn't
attribute to Ferric: there were no application crash events, the plugin had
already rendered correctly, and the instance that came up afterwards never
loaded Ferric at all. A stale Windows Firewall prompt for an unrelated
application was found sitting on that desktop, dating from four days earlier.
I've recorded it as unexplained rather than as either a pass or a fault.

## Licence

MIT. See [LICENSE](LICENSE) and [ATTRIBUTIONS.md](ATTRIBUTIONS.md).

The two noise-reduction curves are the well-known consumer sliding-band
companders, called **Type B** and **Type C** here. Those systems are Dolby
Laboratories' and the names are their trademarks; this is not their product, is
not licensed by them, and is not endorsed by them. No original coefficients or
reference designs were used — see [ATTRIBUTIONS.md](ATTRIBUTIONS.md).
