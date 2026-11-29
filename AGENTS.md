# ferric — for whoever picks this up next

The video signal treated as an analogue tape signal, as an FFGL 2.1 effect for
Resolume (`Ferric`, ID **`FR01`**) and an OpenFX plugin for Resolve, Vegas, Nuke
and Natron (`com.stoatworks.ferric`). C++17 + GLSL 4.1, CMake. `CLAUDE.md` is
the command reference and is not duplicated here; this file is the *why*.

## Two ideas, and why the code is shaped like this

They are genuinely separate. Each has its own header, its own idea, and no
knowledge of the other. They meet only in `ProcessOpenGL`'s pass order.

### 1. Wow and flutter is a timing error, and a picture read off tape has a clock

Every pixel has a **tape time** — how far into the recording the head was when
that pixel came off the oxide — and the horizontal displacement of that pixel is
one scalar error signal evaluated there. That is the whole model. Everything the
effect looks like falls out of the substitution:

- **Wow** (0.5–3 Hz) is slower than one picture, so the frame leans as a whole.
- **Flutter** (6–20 Hz) fits a cycle or two into a picture, so it draws a
  travelling wave down the image — and because the frame's tape time advances,
  the wave **scrolls**. That scroll is what reads as tape rather than as a wobble
  filter, and it is not coded anywhere. It is what a moving clock does to a fixed
  waveform.
- **Scrape** (100 Hz+) fits many cycles in, so it becomes fine horizontal banding.
- Because tape time also varies *along* the line, the error is a per-line
  **stretch** rather than a per-line offset. Lines get longer and shorter. Free;
  it is the `u` term.

### 2. Noise reduction is a round trip through a medium

Not a filter. A sliding-band compander boosts quiet high-frequency detail before
the tape so the tape's noise floor sits under it, and cuts it by the same amount
after — taking the hiss down with it. Nothing is removed. **Everything anybody
recognises about the format is the two ends disagreeing.**

So the chain is the real chain, in the real order:

    input -> ENCODE -> [ tape: time-base error, hiss, dropouts ] -> DECODE -> out

and that order is the design, not an implementation detail. `--denoise` asserts
it directly: encoding alone cannot change the noise floor of a flat field,
because the encoder runs before the tape and there is no hiss there yet.

## Load-bearing invariants

**The scan rate is a CONTROL, and the physically correct value produces nothing.**
A real 625-line picture scans at 15625 lines a second. One scanline is 64
microseconds; flutter at 10 Hz moves through 0.0004 of a cycle in that time, and
a whole frame spans 0.0016. Put the real numbers in and the error is a *constant*
across the entire frame — no vertical structure, no travelling wave, no tearing,
just a frame sliding sideways very slightly. Measured at Flutter 1.0 and the real
scan rate, variation across the picture is under a thousandth of the amplitude.

That is a true fact about videotape rather than a failure of the model: audio wow
and flutter and video time-base error are not the same phenomenon and do not live
in the same band. A VCR tears because of head-drum and servo error at field rate.
So the plugin does not pretend: `Tape Speed` exposes seconds-of-tape-per-picture
from 2 ms (rigid frame) to 2 s (ribbons), the fiction is stated in `Transport.h`,
and the operator chooses how far into it to go.

**`Tape Speed` runs backwards.** The quantity is seconds per picture; a faster
tape means fewer. Getting this inverted is not subtle — the control does the
opposite of its label — but it is invisible to any test that only checks a
control is not dead.

**The compander is one-dimensional and horizontal, and that is the effect.** Tape
knows one axis. A vertical edge is a high frequency to a tape machine; a
horizontal edge is not a frequency at all, it is the next line. Doing it
isotropically would make the stage a detail compressor that happens to be on a
video plugin, and the give-away artifact — vertical edges pumping while
horizontal ones sit perfectly still — would be gone. `--scan` measures both axes
and demands the horizontal one be untouched. It currently reads **9.996 rms
against 0.000**.

**Decode is `g/(1+g)`, and that is exact rather than approximate.**
`(I + gH)^-1 = I - g/(1+g) H` follows directly whenever `H` is a projector. A real
high-pass is only approximately one, so the round trip is only approximately
transparent — `--roundtrip` reports the residual instead of this repo claiming it
is zero. Measured: **0.72 rms for Type B, 1.31 for Type C**, against 3.9 and 4.8
for the same round trip mistracked.

**The decoder derives its control signal from its own output.** That is the
feedback topology, and it is why real decoders track at all. In a per-pixel
shader it is a fixed point, solved by one iteration entirely in scalars — the
detail band shrinks by a factor that follows from the gains alone, so the
encoder's level is predicted arithmetically with no second fetch set.

**The hiss is load-bearing.** Noise reduction with no noise to reduce is an
identity function with extra steps, and the decode stage would have nothing to
show for itself. `Hiss` defaults above zero deliberately.

**Every parameter name is 16 characters or fewer.** FFGL's legacy
`FF_GET_PARAMETER_NAME` hands the host a 16-character, non-null-terminated buffer
and the SDK returns a pointer to the full `std::string`. The plugin stores
eighteen, Resolume copies sixteen, every offline harness passes, and only the
host is ever wrong. Six plugins in this fleet shipped a control called
`Background Opaci`. `--list` flags anything over, and separately lists anything
at exactly 16 — because the host cannot tell "fits exactly" from "cut", so those
need a human.

## Traps that have already cost time here

**☠️ Nothing is ever handed an absolute tape time as a float, and a version that
did would look perfect for the first few minutes of a set.** Scrape indexes its
noise at 220 Hz; twenty minutes in that is an index of 264000, where a float's
spacing is about 0.03 — so adjacent pixels, a few millionths apart, land on the
same float and the noise freezes into blocks. The sines go the same way slightly
later. Nothing about it shows up in a test: every offline render starts at t = 0
and every screenshot is taken in the first minute.

So `phaseAt()` computes the frame's phases once, on the CPU, in double precision,
and wraps them; everything mirrored works in `dt`, the offset *within one
picture*, which is at most two seconds by construction. The hiss index has the
same treatment in the one place that does not go through `phaseAt` — see the ☠️
in `shaders/Passes.cpp`.

**Measured in a real Resolume, this was load-bearing from the first frame, not
after twenty minutes.** Arena's `SetTime` on the macOS test machine read
**499,217,238 ms** — 5.8 days of absolute clock, because the host's clock is not
zeroed when a plugin is instantiated. A `float` at 499217 s has a spacing of
0.03, which is a fifth of a whole picture's worth of tape at the default Tape
Speed; every pixel in a frame would have collapsed onto one or two distinct
values of the error signal. The reasoning that produced this design predicted a
failure twenty minutes into a set. The host was worse than the reasoning.

**`half` is a GLSL reserved word.** It is not on the list anybody quotes, and it
cost the compander pass: `float half = 0.5 * NrTexelX` produced
`'half' : Reserved word` at *runtime*, in a shader assembled from three strings,
so the reported line number referred to a file that does not exist. `--nr` caught
it because it compiles the same string; nothing else would have, and the symptom
in Resolume would have been "the noise reduction does nothing".

**The hash cannot be `fract( sin(x) * 43758.5453 )`.** That idiom is not
mirrorable: `sin` is a library function on the CPU and hardware on the GPU, they
disagree in the last few bits, and multiplying by forty thousand promotes those
bits to the whole answer. The two sides would produce entirely different noise
from identical source and `--tbe` would fail with no pattern to it. It is an
integer hash, masked to 24 bits before the float conversion so that conversion is
exact too. Measured mirror disagreement over 6400 points: **1.9e-5**, all of it
`sin`.

**Decode has to invert the two stages in the OPPOSITE order to encode.** Encoding
is `S2(S1(x))`, so decoding is `S1inv(S2inv(y))`. Invisible with one stage and
wrong by a few percent with two — exactly the size of error that reads as "the
emulation is a bit off" rather than as a bug.

**☠️ A factory preset is an OVERRIDE, not a write, because Resolume does not
consume value events.** It goes on pushing the values it still believes in — the
ones from before the preset — as ordinary `SetFloatParameter` calls, so a naive
"a covered control changed, so drop to Custom" rule fires on the host's own echo
immediately, every time. The dropdown snaps back and nothing happens. This cost
the fleet a shipped release and an external bug report.

`hostSent[]` keeps what the host last *said* separately from what the render
uses, which makes three cases distinguishable: the host restating itself, the
host echoing our preset, and a real edit. Judge on what the value **is**, never
on that it changed. The tolerance is **1e-3**, a host-quantisation allowance and
not a float epsilon — 1e-4 reads a rounded echo of our own value as an edit and
the bug comes straight back. And `seedHostSent()` must run *before* any preset
can be applied, or it records the preset's own values as the host's opening
position and the bug returns by a different route. `--echo` simulates three hosts
— ignores events, honours them, honours-and-quantises — and the third is the one
that catches the tolerance.

**☠️ `grep -q` under `set -o pipefail` fails when it succeeds.** `grep -q` exits
the moment it matches, closing the pipe, killing the upstream command with
SIGPIPE, failing the pipeline. `verify.sh` reported a missing build stamp on a
binary that plainly had one — a check that fails only on success. It bites in
proportion to how much output is left to write, so the `nm` version survived and
the `strings` version did not, which is why the working one was not evidence of
anything. Capture, then match.

**`FFGLShader::Set` has no array overload and no bool overload.** The overloads
are `float`, `vec2`..`vec4` and `int`. An array pushed through the float one is a
`GL_INVALID_OPERATION` that leaves the uniform at zero with nothing anywhere the
plugin can see. `NrThresh`, `NrBoost`, `DoEncode`, `DoDecode` and `ShowTrace` all
go through the raw `glUniform*` calls.

**`ScopedFBOBinding` restores the framebuffer binding and NOT the viewport**, so
an off-screen pass's `ResizeViewPort()` leaks into the pass that draws to the
host's framebuffer. The symptom does not look like a viewport bug: the effect
renders correctly into a *corner* of the frame and leaves the rest untouched.
The host viewport is captured at the top of `ProcessOpenGL` and restored before
the final pass.

**Every `ffglex::Scoped*` binding CLEARS to 0 on scope exit rather than
restoring**, and `FFGLFBO::Initialise` sizes its colour texture under one — so
allocating a buffer silently unbinds the input texture. Correct on every frame
*except* the one that allocates. Every `Ensure()` is called before anything is
bound, and `PassBuffer::Ensure` saves and restores `GL_TEXTURE_BINDING_2D` as
well, so that stops being something a future edit can undo by moving one line.

**A missing `SetTextParameter` override makes the whole plugin
uninstantiable.** `instantiateGL` sets every parameter's default on a fresh
instance and deletes the instance if any set returns FF_FAIL; the base class's
`SetTextParameter` is a stub returning exactly that. Declaring the About text
block without overriding it means no real host can load the plugin — while every
harness that drives the class directly passes, because they bypass `plugMain`.
`verify.sh`'s ffgltest step is the only thing here that would catch it.

**The trace overlay's digit cells need two aspect corrections, not one.** Panel
space is not square and is not the frame's shape either. The first version
divided by the frame aspect where it should have multiplied, and produced glyphs
twenty-one pixels wide and six tall — which looked like a blending bug.

**☠️ No time passed means NO release, not a whole one.** Resolume draws each
instant more than once (its preview, its output, its thumbnails) with `SetTime`
repeating the same time and the spectrum unchanged between (measured in Arena
7.29). Up to 0.2.0 `updateAudio` treated a zero step as "snap": a release of
1.0. So on the second draw of every frame each falling level dropped straight to
the spectrum, and the ~150 ms fall that Level Depth, Band Depth and the band half
of Beat Depth are built on never happened in Resolume at all, while a harness
drawing each frame once saw it perfectly. Now only the very first frame snaps; a
zero or backwards step (a repeat, a loop, a scrub) releases nothing, and the
next frame measures from where it landed. The release was also timed a frame
late: `updateAudio` read `lastHostTime`, which is the PREVIOUS frame's until
`ProcessOpenGL` has finished with it, so it is now handed this frame's `now`.

`frtest --repeat` drives two instances on one clock and one spectrum (loud for
five frames, then silence), one drawn once a frame and one three times, with
every reactive depth up, Sync locked and dropouts on, and requires the envelope
and the picture to agree frame by frame. The frames alternate 60 and 20 fps,
because at an even rate a release timed off the previous frame's delta is
indistinguishable from the right one, and the drawn-once envelope is held to the
release's own exponential. The envelope must still be falling two frames into
the silence, or agreeing at zero would prove nothing. On the old code the two
envelopes were 0.7165 apart.

**☠️ The picture is PREMULTIPLIED both ways, so light added to the colour is
light added to the layer beneath.** An FFGL host hands an effect premultiplied
input and reads its output the same way. The tape pass added hiss and the
dropouts' near-white straight to `c`, and head wear blurred `rgb` but not alpha:
on a keyed clip the transparent areas came out hissing, dropouts drew white
streaks across them, and every edge grew a halo of colour outside the matte and
a dark fringe inside it. None of it could show on an opaque card, which is all
the harness had. Now the hiss amplitude and the dropout colour are multiplied by
alpha, which is the same grain on the straight colour at any coverage and
nothing where there is no picture, and `ferricWear` blurs all four channels
(the weights sum to exactly 1.0 in float, so an opaque clip's alpha stays
exactly 1.0). Every alpha factor is 1.0 on an opaque clip, so opaque output is
byte-identical. `CpuPasses.cpp` mirrors all three for the OpenFX build.

`frtest --transparent` renders a matte card (a clear top third with a block of
picture in it, a half-coverage grey band, an opaque grey band) and requires no
colour above one code value in any pixel with alpha 0, on the GPU and the CPU
passes alike, and the hiss at half coverage to be half the opaque grain,
premultiplied. Clearing only the fully transparent pixels would pass the first
and fail the second. On the old shaders 26,400 transparent pixels were lit.

⚠️ **Noise reduction still rings across a hard matte edge.** The compander works
on premultiplied colour, so a hard matte edge is a hard edge to it and the round
trip rings a pixel or two out across it: at Type B or C, level-matched, about
200 of 51,000 transparent pixels light, at most 11/255. A different mechanism
from the grain, so `--transparent` runs with NR off. The fix is to compand the
straight colour, and it has not been done.

## Tests that were wrong, and what that taught

Worth recording because in both cases the plugin was right and the check was not,
and both looked like failures at first.

**`--drive` asserted that Inverted reverses the mistracking, using a bass-only
spectrum.** Natural routes *treble* to the decoder, so with no treble it
correctly pushes by zero, and zero has no sign to compare against. The check now
uses a bass-only spectrum for the lurch half and a full-range one for the
mistracking half.

**`--denoise` asserted that encoding without decoding lifts the noise floor.** It
does not, and cannot: the encoder is upstream of the medium. On a flat field it
is a bit-for-bit no-op. That failure was the pass order being exactly right, so
the assertion was inverted into a check *for* it — encode-only must be identical
to Off on a flat field, and plainly different on a picture with detail.

**`tools/sweep.py` reported `Route` dead.** Natural and Treble Only share a
mistracking band, so with no beat depth in the context they render identical
frames. The endpoints are now Natural against Inverted, which differ on every
path. Worth knowing that a sweep reporting a dropdown dead is *sometimes right* —
this fleet has shipped an option whose two entries were byte-identical code
paths — so check which it is before changing the endpoints.

## What the real hosts established, 2026-08-26

Arena 7.27.1 rev 15990 on both, driven over the REST API.

**The FFGL 16-character limit does NOT apply to option element names.** Fleet
lore has this as "unverified either way". It is now verified in one direction:
`Encode + Decode` (15), `Compact Cassette` (16), `Reel to Reel` (12) and
`Treble Only` (11) all came back from Arena complete, on both platforms. So a
dropdown entry may be as long as it needs to be; only the parameter's own name
is cut at sixteen.

**Resolume's clock is a large absolute value.** See the ☠️ above — this is the
single most useful number the host test produced.

**The preset override pattern survives Resolume.** A preset applied through the
API held across nine seconds of the host restating its own values, and a manual
edit of a covered control released it back to Custom and kept the edit. That is
the bug that cost the fleet a shipped release, and it is the first time the fix
has been observed rather than simulated.

**Mesa llvmpipe compiles all three programs.** A genuinely different GLSL
compiler from Apple's, so `half` was not the only reserved-word risk and there
are no others. It proves correctness, never performance.

⚠️ **One unexplained Arena restart on the Windows box.** No application crash
events, the plugin had already rendered correctly, and the instance that came up
afterwards never loaded Ferric at all. A stale Windows Firewall prompt for an
unrelated application (`frame-ferret`, prefetch entry dated four days earlier)
was found modal on that desktop, which is what returned 412 to every subsequent
edit. Recorded as unattributed rather than as either a pass or a fault — if it
recurs, that is the thing to chase.

## Resolume's own preset menu, from 0.2.1

The effect puts eleven presets in Resolume's own preset menu, the dropdown at the
top of its panel: the nine rows of `Presets.h`, each also setting the Preset
control to its own name, plus **Level Wow** and **Kick Slip**, which the Preset
control does not have. Both are reactive (Level Depth 0.8; Beat Depth 1.0 with
Sync Locked and Band Depth 0.6 under Type B), so like Beat Slip and Breathing
they do little with nothing routed.

**How they are made.** Three files, two tools, one direction:

    source/Presets.h  +  presets/arena-extra.json
            |  tools/arena_presets_table.py
            v
    presets/arena.json
            |  arena_presets.py build .   (stoatworks-backend/resolume-presets)
            v
    presets/arena/**.xml   -- committed, compiled in by cmake/ArenaPresets.cmake

`tools/verify.sh` runs `arena_presets_table.py --check` and the kit's
`build . --check`, so a retune of `Presets.h` that is not carried through fails
it. Without the backend checkout the XML half is a skip. `source/ArenaPresets.{h,cpp}`
and `cmake/ArenaPresets.cmake` are vendored from the backend: fix them there and
re-run its `sync.sh`. The demo's port and the OpenFX menu read `Presets.h` and
nothing else, so the two extras are Resolume-only by construction.

**What it writes and where.** The first instance in an Arena or Avenue process
writes the XML into `Documents/Resolume <Edition>/Presets/Video Effects/SW Ferric/`
before Resolume reads that tree. It does nothing in any other host (the OpenFX
build does not carry it at all), never deletes, and never overwrites a file it
did not write: a ledger outside Resolume's folders records what it wrote, so a
preset the user edited keeps the edit, one the user deleted stays deleted, and
one nobody touched is updated by a release that changes it.
`STOATWORKS_ARENA_PRESETS=off` stops it.

**Traps in the table.**

- **The kit writes every control it is not told to keep at its default**, so
  `keep` is everything the Preset control does not cover: Mix, Show Trace, the
  Audio routing, Beat Decay, Division, Route, and Arena's own Opacity. Leave
  one out and every preset resets it.
- **Choices are written by option NAME**, looked up in `presets/arena-schema.json`
  (harvested from Arena by the kit), never by position.
- **An extra that sets a dependent control without its enabler does nothing.**
  Kick Slip sets Sync to Locked because Beat Depth has no grid to slip on
  without it.
- **The installer never removes a preset dropped from the bundle.** After a
  rename, delete the old XML from Resolume's folder by hand before checking, or
  Arena lists both.

**What the host has checked.** In Arena 7.29 on macOS, `arena_presets.py check`
(same kit) added the effect with each preset and read every value back over
REST: all eleven are listed, and each recalls exactly the values
`presets/arena.json` asks for. That check sets values and reads them back; it
never looks at the picture. The release and transparency fixes are proved in
the harness, not in Resolume. On Windows: in Arena 7.27.1 in a virtual machine with no graphics card, the CI build loads with all 34 controls as they should be, draws, and lists all eleven presets, each recalling exactly.

## The OpenFX build, and the rules it lives by

**One model, two renderers.** `ferric_dsp` (Transport, Compander, Drive,
Controls, the preset table) has no GL and no host in it and links into both
plugins and the harness. The OpenFX plugin's per-pixel work is
`source/CpuPasses.cpp`, a C++ mirror of `shaders/Passes.cpp` and the compander
half of `shaders/Compand.cpp`, block for block, marked `//= mirrored` on both
sides. **Edit a marked GLSL block and you must edit its twin**; `frtest --cpu`
renders both and fails when they part, and its control proves it can.

**OpenFX renders frames out of order, alone and concurrently, so nothing may be
remembered between renders.** Every frame is a function of the input at that
time, the parameters at that time and the time. That cost exactly one thing:
the hiss and dropout phases, which FFGL integrates over clamped frame deltas,
are `seconds × rate` in OpenFX (`cpu::frameAt`). The rate lives in
`controls::tapeRates` for both, so they cannot drift apart; for a host that
starts at zero and never stalls the two are the same number, which is why the
comparisons can be exact.

**☠️ Fusion reports the frame rate on the effect but not on its clips;
time-based controls read the effect's, and assume 24 fps only where a host
reports none.**
DaVinci Resolve's Fusion page provides `kOfxImageEffectPropFrameRate` on the
effect (the timeline's rate: 24 or 25 on a 24 or 25 fps timeline, measured
2026-10-04) but on neither clip, and the Support library turns a missing
property into an exception that fails the action -- found in a real Resolve
21.1, where every frame came back kOfxStatErrMissingHostFeature because the
first build read the clips'. So `frameRate()` in FerricOFX.cpp tries the output
clip, the source clip and the effect, each in its own try/catch, and falls back
to 24 (Resolve's default timeline rate); in Fusion the effect's answers. With
that, it rendered in the same Resolve on 2026-10-04 and matched the test host at
24 fps to 1/255. The rule is general: **no host property may escape an action.**
The premultiplication state and the source's region of definition are read the
same way, the preset copy is exception-safe, and a refused thread suite falls
back to one thread. Fusion also omits the clips' Unmapped frame rate and range
and the render-status properties; nothing here reads them, and the Support
library reads the render-status pair with throwing off.

**No Reaction group in OpenFX, and no pretending.** No audio, no tempo, no bar
phase. The parameters are not declared; `cpu::frameAt` forces the Reaction
fields to their defaults and runs `drive::compute` on a zeroed input, which is
the FFGL build's own arithmetic with nothing routed. Presets that set a reactive
depth (Beat Slip, Breathing) are filtered out of the OpenFX menu by reading the
table, so the OpenFX menu's indices are not the table's: **append presets, never
insert.**

**The agreement is 1/255, and that is a measurement, not a target.** Last-bit
float differences (GPU fusing and reciprocating, fixed-point bilinear weights,
`sin()`) flip the rounding of pixels that sit on a code-value boundary. A
neutral Ferric is bit-exact both ways. Rounding the CPU's intermediates to half,
to match the GPU's RGBA16F buffers, was tried and changed nothing. If `--cpu`
ever reports 2/255 or more, something stopped being a mirror; look before
loosening.

**Tiles are off and the whole frame is read.** The tape pass is a warp, and off
the end of a line it reads the line next door. Each pass runs over the whole
frame in bands of rows across the host's threads, with a barrier between passes
-- the CPU's version of three draws into three buffers.

### Declare the output frame-varying, or Fusion repeats a generator's first frame

`getClipPreferences` calls `setOutputFrameVarying( true )`. The transport's wow,
flutter and noise run off the frame's time. Without that declaration a host may
treat the output as fixed while the inputs and parameters hold still. Measured
2026-10-04 in Resolve Studio 21.1's Fusion page: every fleet generator rendered
frames 20-22 byte-identical, none having declared it, and with the declaration they
animate.

A tool fed by a MediaIn is re-rendered every frame either way, so in Fusion this
changes nothing visible; the declaration is still the correct one, and other hosts
(Nuke, Natron) cache by it.

The flag changes no pixels: `ofxprobe` renders byte-identical with and without it,
on a moving sequence, on a still and under `--quirks fusion`.

## The browser demo (`demo/`)

Live at **https://ferric-demo.stoatworks-labs.com** since 2026-10-28. `CLAUDE.md`
has the commands; this is what it is and what it is not.

**Two halves, not equally faithful.** The GPU half is the plugin's: `demo/shaders.js`
is the raw strings of `source/shaders/*.cpp` plus `kHeader`, spliced by
`demo/tools/check_shaders.py --write`, run as the same three passes into the same
RGBA16F buffers. The CPU half is a PORT in `demo/ferric.js`: `phaseAt`, `error`
and `weightedPercent` (Transport.cpp), every conversion (Controls.cpp),
`uniforms` (Compander.cpp), `compute` (Drive.cpp), the preset table, and the CPU
part of `ProcessOpenGL` as `FerricFrames.frame()`, which returns every uniform.
JavaScript's numbers are doubles, so `phaseAt` is the same arithmetic; the
floats are `Math.fround` where the C++ narrows.

**What the page leaves out, and why that is exact.** Audio, Level Depth, Band
Depth and Route are not on the panel: a browser has no FFT parameter and asking
for a microphone is not worth it. With silence every band and the level are
zero, so at their defaults those three change nothing. They are held at the
defaults, or at what a preset writes (Breathing writes Band Depth 0.75, which
with silence pushes by 0). Sync, Beat Depth, Beat Decay and Division read the
host's tempo, not audio, so they are there: the page is the host, at 120 BPM
with the bar position from its clock, as `frtest` drives the plugin. A beat
lurches by `0.35 x` Beat Depth (Drive.cpp's floor for silence); a kick drum in
Resolume takes it to the whole depth. The Preset parameter is the plugin's, at
the bottom: choosing one writes the covered controls (the page moves the
sliders; Resolume does not), and editing a covered one drops to Custom. The
About block is not on the panel.

**How it is held to the plugin.**
- `demo/tools/check_shaders.py` (in `verify.sh`): every shader piece character
  for character, and the assembly lines in Passes.cpp, Ferric.cpp and ferric.js.
- `demo/tools/crosscheck/crosscheck.sh` (in `verify.sh`, needs Node):
  `printer.cpp` built against the plugin's own Transport/Controls/Compander/Drive
  and `frames.mjs` over ferric.js run one scenario (`scenario.py`: every slider
  across its travel, every dropdown element and one past the end, every preset
  for two seconds, Resolume's 499,217 s clock, a stall and a scrub, the beat at
  every division and three decays, 300 random states). Measured 2026-10-28:
  **548,532 of 550,194 values identical to the bit.** The rest are libm: Apple's
  `powf` is not correctly rounded (about one slider position in 170 comes out an
  ULP from `Math.pow` rounded to float), and a one-ULP rate moves a phase a long
  way at half a million seconds. `compare.py` allows a phase to differ only where
  that case's own rate differs. `printer.cpp` composes ProcessOpenGL's CPU part
  by hand (the real method needs a GL context), so that composition is checked by
  a reader and by the frames below.
- `demo/tools/crosscheck/pixels.py` (manual: Chrome and `build/frtest`): the
  page's renderer against `frtest --pipe`, the real class, on the test card at
  640 x 360 after 60 frames at 60 fps. Measured 2026-10-28 on an M4 Max, page on
  ANGLE Metal: **eight of nine cases with every pixel within 1/255**; Head Clog
  92.5% within 1/255 and worst 3/255. On SwiftShader the same, plus at most five
  single pixels a case (of 230,400) on the other side of a hard edge.

**☠️ The arm64 plugin fuses multiply-adds; the port follows the source as
written.** Apple clang's default `-ffp-contract=on` turns
`kHissWidthNew + ( kHissWidthOld - kHissWidthNew ) * headWear` into one `fmadd`,
so at Head Wear 0.8 the Apple Silicon build's hiss width is one ULP from what
the expression gives unfused, which is what the x86_64 slice computes and what
ferric.js computes. The hiss rate then differs by a part in ten million and the
hiss has drifted a fraction of a grain after a second: that is all of Head Clog's
3/255. With the fused width put into the port for one run it went to 100% within
1/255; it was put back, because the source is the reference and the two slices
already disagree. `crosscheck.sh` builds `printer.cpp` with
`-ffp-contract=off` for the same reason.

**Traps met building it.**
- **A cue sheet that sets `Preset` and a covered control does not do what it
  reads as.** Tracks are applied in name order every frame: the covered control
  first, then Preset, which overwrites it on frame 0; from frame 1 on the host is
  "restating" the same value, which the override rule ignores. So `0 Preset 6` +
  `0 Hiss 0` renders Head Clog's hiss, not none. To compare a variation of a
  preset, set every value explicitly.
- **`compare.py`'s control caught a bug in `compare.py`.** It once split cases
  on line numbers instead of lines, so every phase difference looked explained
  and the 0.1% mutant passed. Keep the control.
- **JSON hands over doubles; the host holds floats.** `pixels.mjs` rounds every
  host value with `Math.fround`; without it the hiss width happened to round to
  the fused answer and hid the FMA difference.

## Measured, on Apple Silicon

| what | reading |
|---|---|
| mirror disagreement, error signal, 6400 points | 1.9e-5 (tolerance 2e-4) |
| mirror disagreement, gain law | 2e-7 (tolerance 1e-5) |
| identity, neutral settings | 0/255 worst, bit-exact |
| round trip, Type B / Type C | 0.72 / 1.31 rms |
| the same, mistracked | 3.95 / 4.78 rms |
| compander along the scan / across it | 9.996 / 0.000 rms |
| noise floor, Type B / Type C decode | −4.4 dB / −5.1 dB |
| Type C's advantage over B, hiss 0.6 → 0.15 | −0.76 dB → −3.51 dB |
| audio envelope, drawn once vs three times a frame, 20 uneven frames (`--repeat`) | identical; 0.7165 apart on the 0.2.0 code |
| transparent pixels lit by hiss, dropouts and wear on the matte card (`--transparent`) | 0, GPU and CPU; 26,400 on the 0.2.0 shaders |
| hiss at half coverage against opaque, premultiplied | half (ratio held to 0.4–0.6) |
| NR Type B or C ringing across a hard matte edge (known, not fixed) | at most 11/255 on about 200 of 51,000 transparent pixels |
| 1080p, Type C + dropouts | 0.34 ms/frame |
| 4K, Type C + dropouts | 0.70 ms/frame |
| OpenFX CPU passes vs GPU, 14 cases (`--cpu`) | 1/255 worst, 0 pixels over 1/255 |
| the `.ofx` in ofxprobe vs the FFGL plugin (`ofxcheck.py`), 13 cases stock / 14 extended, 8-bit and float | 1/255 worst, 0 pixels over 1/255 |
| the `.ofx`, frame 9 alone vs after 0..8 vs out of order | byte-identical |
| the `.ofx` in Resolve 21.1's Fusion page vs the test host at 24 fps, 6 frames at 1080p | 1/255 worst, 0 pixels over 1/255 |
| OpenFX CPU passes, 1080p, Type C + dropouts | 215 ms on 1 thread, 27.6 ms on 8 |
| OpenFX plugin in the host, 1080p 8-bit, 8 threads | ~31 ms Type C + dropouts, ~15 ms defaults (medians) |
| OpenFX CPU, 4K | 863 ms on 1 thread, 144 ms on 8 |
| browser demo's port vs the C++, one scenario (`crosscheck.sh`) | 548,532 of 550,194 values bit-identical; the rest libm's last bit |
| browser demo's frames vs `frtest --pipe`, 9 cases, ANGLE Metal | 8 cases all pixels within 1/255; Head Clog 92.5%, worst 3/255 (FMA, above) |

The two-stage signature is the interesting row: Type C pulls further ahead of
Type B as the recorded level drops, which is what a second stage an order below
the first is *for*, and `--denoise` asserts the trend rather than a bare margin.
