// GENERATED from source/shaders/*.cpp by demo/tools/check_shaders.py --write.
// Do not edit: tools/verify.sh fails if a character of this differs from the
// plugin's. The one escape allowed is \` for a backtick inside a comment.

// kHeader, source/shaders/Passes.cpp (an ordinary string literal, escapes decoded)
export const HEADER = "#version 410 core\nin vec2 uv;\nout vec4 fragColor;\n";

// kVertex, source/shaders/Vertex.cpp
export const VERTEX = `#version 410 core
uniform vec2 MaxUV;

layout( location = 0 ) in vec4 vPosition;
layout( location = 1 ) in vec2 vUV;

out vec2 uv;

void main()
{
	gl_Position = vPosition;
	uv = vUV * MaxUV;
}
`;

// kTbeFunctions, source/shaders/Tbe.cpp
export const TBE_FUNCTIONS = `
//---------------------------------------------------------------------------
// The transport, as uniforms. Rates and gains arrive with the machine profile
// already multiplied in, so nothing here knows what a machine is.
//---------------------------------------------------------------------------
uniform float TbeWowRate;      // Hz, after the machine multiplier
uniform float TbeFlutRate;     // Hz, after the machine multiplier
uniform float TbeWowGain;      // machine gain * Wow depth
uniform float TbeFlutGain;
uniform float TbeScrapeGain;
uniform float TbeDriftGain;
uniform float TbePeriodic;     // machine's once-per-revolution weight
uniform float TbeLurch;        // added straight in, from the audio drive

// The frame's phases. Computed on the CPU in double precision and wrapped --
// see Transport.h. Everything below works in \`dt\`, the offset within ONE
// picture, so no argument here is ever large.
uniform float TbePhaseWow1;
uniform float TbePhaseWow2;
uniform float TbePhaseFlut1;
uniform float TbePhaseFlut2;
uniform float TbePhaseScrape;
uniform float TbePhaseDrift;

uniform float TbeSeconds;      // seconds of tape per picture
uniform float TbeLines;        // scanlines the picture quantises to

#define FERRIC_TAU 6.28318530717958647692
#define FERRIC_SCRAPE_HZ 220.0
#define FERRIC_DRIFT_HZ 0.13
#define FERRIC_WOW_RATIO 0.37
#define FERRIC_FLUT_RATIO 2.13

//= mirrored -- integer hash, value noise and fbm
uint ferricHashU( uint v )
{
	v = v * 747796405u + 2891336453u;
	uint w = ( ( v >> ( ( v >> 28 ) + 4u ) ) ^ v ) * 277803737u;
	return ( w >> 22 ) ^ w;
}

float ferricHashF( int i )
{
	uint h = ferricHashU( uint( i + 65536 ) );
	return float( h & 0xFFFFFFu ) * ( 1.0 / 16777216.0 );
}

float ferricValueNoise( float x )
{
	float fx = floor( x );
	int i = int( fx );
	float f = x - fx;
	float u = f * f * ( 3.0 - 2.0 * f );

	float a = ferricHashF( i );
	float b = ferricHashF( i + 1 );
	return ( a + ( b - a ) * u ) * 2.0 - 1.0;
}

float ferricFbm( float x )
{
	return ( 0.5 * ferricValueNoise( x )
	       + 0.25 * ferricValueNoise( x * 2.03 + 11.1 )
	       + 0.125 * ferricValueNoise( x * 4.07 + 23.7 ) )
	     * ( 1.0 / 0.875 );
}
//= end mirrored

//= mirrored -- transport::error
// Returns the whole error in .x and the slow part -- wow and drift, what a sync
// separator would follow -- in .y.
vec2 ferricError( float dt )
{
	float fw = max( 0.01, TbeWowRate );
	float ff = max( 0.01, TbeFlutRate );

	float wowSine = 0.62 * sin( TbePhaseWow1 + FERRIC_TAU * fw * dt )
	              + 0.38 * sin( TbePhaseWow2 + FERRIC_TAU * fw * FERRIC_WOW_RATIO * dt + 1.7 );

	float rev = 0.5 + 0.5 * sin( TbePhaseWow1 + FERRIC_TAU * fw * dt + 0.3 );
	float rev2 = rev * rev;
	float revPulse = ( rev2 * rev2 * rev2 - 0.2255859375 ) * ( 1.0 / 0.7744140625 );

	float wowSig = wowSine + TbePeriodic * ( revPulse - wowSine );
	float wowPart = wowSig * TbeWowGain;

	float flutSig = 0.70 * sin( TbePhaseFlut1 + FERRIC_TAU * ff * dt + 0.9 )
	              + 0.30 * sin( TbePhaseFlut2 + FERRIC_TAU * ff * FERRIC_FLUT_RATIO * dt + 2.4 );
	float flutPart = flutSig * TbeFlutGain;

	float scrapePart = ferricValueNoise( TbePhaseScrape + FERRIC_SCRAPE_HZ * dt ) * TbeScrapeGain;
	float driftPart = ferricFbm( TbePhaseDrift + FERRIC_DRIFT_HZ * dt ) * TbeDriftGain;

	float slow = wowPart + driftPart;
	return vec2( slow + flutPart + scrapePart + TbeLurch, slow );
}
//= end mirrored

//= mirrored -- transport::pictureTapeOffset
// \`pic\` is picture space: 0..1 with y = 0 at the TOP. The flip out of GL space
// happens once, in each main(), and everything downstream of it works here.
float ferricTapeOffset( vec2 pic )
{
	float lines = max( 1.0, TbeLines );

	// Quantised to a whole scanline vertically and left continuous
	// horizontally. Both halves matter: without the floor the error varies
	// smoothly down the picture and the result is a warp rather than a scan,
	// and without the continuous x every line is a rigid offset and lines never
	// stretch.
	float line = floor( pic.y * lines );

	return ( line / lines ) * TbeSeconds + pic.x * ( TbeSeconds / lines );
}
//= end mirrored
`;

// kCompandFunctions, source/shaders/Compand.cpp
export const COMPAND_FUNCTIONS = `
//---------------------------------------------------------------------------
// The compander, as uniforms. The type, the stage table and the strength are
// all resolved away on the CPU: a stage this type does not have arrives with a
// zero boost, which makes both branches an identity.
//---------------------------------------------------------------------------
uniform float NrThresh[ 2 ];
uniform float NrBoost[ 2 ];
uniform float NrMistrack;   // linear level multiplier the decoder is wrong by
uniform float NrTexelX;     // 1.0 / render width

//= mirrored in CpuPasses.cpp -- kWide, kNarrow and ferricScanAt
// Eleven taps at one-pixel spacing. Wide is a sigma-3 weighting of them and
// narrow a sigma-1, so the band the compander works on can slide between two
// corner frequencies for the cost of one fetch set. Unnormalised; the loop
// divides by the weight it accumulated, which is cheaper than getting six
// decimal places right twice.
const float kWide[ 6 ]   = float[ 6 ]( 1.0, 0.945959, 0.800737, 0.606531, 0.411112, 0.249352 );
const float kNarrow[ 6 ] = float[ 6 ]( 1.0, 0.606531, 0.135335, 0.011109, 0.000335, 0.0000037 );

struct FerricScan
{
	vec3 lpWide;
	vec3 lpNarrow;
	/// Mean absolute deviation from the wide low-pass, on luma. The side chain's
	/// rectifier: what the compander decides how hard to work from.
	float level;
};

/// \`base\` is unscaled 0..1 uv; \`maxUV\` is applied at the fetch, so this works
/// against a padded host texture and an unpadded buffer of ours alike.
FerricScan ferricScanAt( sampler2D tex, vec2 base, vec2 maxUV )
{
	FerricScan s;
	s.lpWide = vec3( 0.0 );
	s.lpNarrow = vec3( 0.0 );

	float wSum = 0.0;
	float nSum = 0.0;
	vec3 taps[ 11 ];

	// Half a texel inside the picture at every fetch. GL_LINEAR at the very
	// edge of a padded host texture takes half its weight from undrawn padding,
	// and the compander would read that as a colossal high-frequency edge and
	// slam the whole side chain.
	float halfTexel = 0.5 * NrTexelX;

	for( int k = -5; k <= 5; ++k )
	{
		float x = clamp( base.x + float( k ) * NrTexelX, halfTexel, 1.0 - halfTexel );
		vec3 c = texture( tex, vec2( x, base.y ) * maxUV ).rgb;

		int a = abs( k );
		taps[ k + 5 ] = c;
		s.lpWide += c * kWide[ a ];
		s.lpNarrow += c * kNarrow[ a ];
		wSum += kWide[ a ];
		nSum += kNarrow[ a ];
	}

	s.lpWide /= wSum;
	s.lpNarrow /= nSum;

	float dev = 0.0;
	for( int k = 0; k < 11; ++k )
		dev += abs( dot( taps[ k ] - s.lpWide, vec3( 0.299, 0.587, 0.114 ) ) );

	s.level = dev * ( 1.0 / 11.0 );
	return s;
}
//= end mirrored

//= mirrored -- compander::encodeGain
float ferricGain( int stage, float level )
{
	float t = max( 1e-6, NrThresh[ stage ] );
	float l = max( 0.0, level );
	return NrBoost[ stage ] / ( 1.0 + l / t );
}
//= end mirrored

//= mirrored -- compander::slide
float ferricSlide( int stage, float level )
{
	float t = max( 1e-6, NrThresh[ stage ] );
	float l = max( 0.0, level );
	return l / ( l + t );
}
//= end mirrored

//= mirrored in CpuPasses.cpp -- ferricEncode
vec3 ferricEncode( vec3 c, FerricScan b )
{
	float lvl = b.level;

	float g1 = ferricGain( 0, lvl );
	vec3 d1 = c - mix( b.lpWide, b.lpNarrow, ferricSlide( 0, lvl ) );
	vec3 y = c + g1 * d1;

	// Stage two sees stage one's OUTPUT, whose detail band is (1+g1) times as
	// big, so its level is predicted rather than re-measured. That prediction is
	// the one approximation in this file and it is a good one: the low-pass of a
	// high-passed signal is near zero, so y's low-pass is c's. Re-measuring
	// would be eleven more fetches to move the second stage's gain by less than
	// the level control's own resolution.
	float lvl2 = lvl * ( 1.0 + g1 );
	float g2 = ferricGain( 1, lvl2 );
	vec3 d2 = y - mix( b.lpWide, b.lpNarrow, ferricSlide( 1, lvl2 ) );
	return y + g2 * d2;
}
//= end mirrored

//= mirrored in CpuPasses.cpp -- ferricDecode
vec3 ferricDecode( vec3 y, FerricScan b )
{
	// The decoder never saw the input, so it derives its control signal from its
	// own OUTPUT. That is the feedback topology, and it is why real decoders
	// track at all rather than merely approximately undoing things.
	//
	// It is a fixed point, and this is one iteration of it -- done entirely in
	// scalars, with no second fetch set. Decoding shrinks the detail band by a
	// factor that follows from the gains alone, so the encoder's level can be
	// predicted from the encoded level arithmetically.
	float lvlY = b.level * NrMistrack;

	float g1 = ferricGain( 0, lvlY );
	float g2 = ferricGain( 1, lvlY * ( 1.0 + g1 ) );
	float shrink = ( 1.0 / ( 1.0 + g1 ) ) * ( 1.0 / ( 1.0 + g2 ) );

	float lvlX = lvlY * shrink;
	g1 = ferricGain( 0, lvlX );
	float lvl2 = lvlX * ( 1.0 + g1 );
	g2 = ferricGain( 1, lvl2 );

	// ⚠️ Inverted in the OPPOSITE order to the encode. Encoding is S2(S1(x)), so
	// decoding has to be S1inv(S2inv(y)) -- stage two comes off first. This is
	// invisible with one stage, because there is nothing to get out of order,
	// and wrong by a few percent with two: exactly the size of error that reads
	// as "the emulation is a bit off" rather than as a bug.
	vec3 z = y - ( g2 / ( 1.0 + g2 ) ) * ( y - mix( b.lpWide, b.lpNarrow, ferricSlide( 1, lvl2 ) ) );
	return z - ( g1 / ( 1.0 + g1 ) ) * ( z - mix( b.lpWide, b.lpNarrow, ferricSlide( 0, lvlX ) ) );
}
//= end mirrored
`;

// kEncodeMain, source/shaders/Passes.cpp
export const ENCODE_MAIN = `
//= mirrored in CpuPasses.cpp -- encodeRows
uniform sampler2D InputTexture;
uniform vec2 InputMaxUV;
uniform int DoEncode;

void main()
{
	vec4 src = texture( InputTexture, uv * InputMaxUV );
	vec3 c = src.rgb;

	if( DoEncode == 1 )
		c = ferricEncode( c, ferricScanAt( InputTexture, uv, InputMaxUV ) );

	fragColor = vec4( c, src.a );
}
//= end mirrored
`;

// kTapeMain, source/shaders/Passes.cpp
export const TAPE_MAIN = `
//= mirrored in CpuPasses.cpp -- fetch, wear, hash2 and tapeRows
uniform sampler2D TapeTexture;   // pass one's buffer: no padding, MaxUV is 1

uniform float TbeAmount;         // peak displacement, fraction of picture width
uniform float TbeVertical;       // how much of the slow error moves the frame
uniform float TbeAspectWH;       // width / height, so vertical moves as far as horizontal

uniform float HissAmp;
uniform float HissWidth;         // correlation length, pixels along the scan
uniform float HissPhase;         // wrapped on the CPU -- see below
uniform float DropoutP;
uniform float DropBlocks;        // dropout blocks across one line
uniform float DropPhase;
uniform float HeadWear;
uniform float TexelX;
uniform float PixelsPerLine;

vec4 ferricFetch( vec2 pic )
{
	return texture( TapeTexture, clamp( vec2( pic.x, 1.0 - pic.y ), vec2( 0.0 ), vec2( 1.0 ) ) );
}

/// Head wear: bandwidth lost along the scan. Five taps, horizontal only, for
/// the same reason everything else here is horizontal -- a worn head loses high
/// frequencies, and a picture's high frequencies along the tape are its
/// vertical edges.
///
/// All four channels. The picture is premultiplied, so blurring the colour
/// without the alpha smears colour out past the matte -- a halo of added light
/// beside every edge of a keyed clip, and a dark fringe inside it. The weights
/// sum to exactly 1.0 in float, so an opaque clip's alpha stays exactly 1.0.
vec4 ferricWear( vec2 pic, float radius )
{
	if( radius <= 0.0 )
		return ferricFetch( pic );

	float t = TexelX * radius;
	return ferricFetch( pic ) * 0.40
	     + ( ferricFetch( pic + vec2( t, 0.0 ) ) + ferricFetch( pic - vec2( t, 0.0 ) ) ) * 0.24
	     + ( ferricFetch( pic + vec2( 2.0 * t, 0.0 ) ) + ferricFetch( pic - vec2( 2.0 * t, 0.0 ) ) ) * 0.06;
}

float ferricHash2( int a, int b )
{
	uint h = ferricHashU( uint( a + 65536 ) * 1664525u + uint( b + 65536 ) );
	return float( h & 0xFFFFFFu ) * ( 1.0 / 16777216.0 );
}

void main()
{
	// Out of GL space and into picture space, once, here. Everything below --
	// and everything in Tbe.cpp -- works with y = 0 at the top.
	vec2 pic = vec2( uv.x, 1.0 - uv.y );

	float dt = ferricTapeOffset( pic );
	vec2 e = ferricError( dt );

	float dx = e.x * TbeAmount;

	// Vertical hold follows the slow part only, and is converted into
	// picture-HEIGHT units so a given Amount moves the frame the same visible
	// distance up as it does sideways. Without the aspect term the vertical
	// component is nearly half as strong on a 16:9 render as on a square one,
	// which reads as the control being weak rather than as a unit mistake.
	float dy = e.y * TbeAmount * TbeVertical * TbeAspectWH;

	vec2 src = vec2( pic.x - dx, pic.y - dy );

	// Content pushed off the end of a line came from the line NEXT DOOR, because
	// that is what is adjacent to it on the tape. Wrapping to the other edge one
	// scanline over is not a trick to avoid clamping -- it is what a picture
	// looks like when the line it is made of has been shifted in time, and it is
	// where the diagonal tear at the edge of a badly tracking tape comes from.
	//
	// One wrap only. A displacement past a whole line width is further than any
	// of this is claiming to model.
	float lines = max( 1.0, TbeLines );
	if( src.x < 0.0 )
	{
		src.x += 1.0;
		src.y -= 1.0 / lines;
	}
	else if( src.x > 1.0 )
	{
		src.x -= 1.0;
		src.y += 1.0 / lines;
	}

	vec4 worn = ferricWear( src, HeadWear * 4.0 );
	vec3 c = worn.rgb;
	float alpha = worn.a;

	// Hiss. Indexed along the SCAN -- one dimension, the tape's -- so it comes
	// out smeared horizontally and independent line to line. That is why video
	// noise looks like horizontal grain and film grain does not.
	//
	// ☠️ Scaled by alpha, because \`c\` is PREMULTIPLIED -- an FFGL host hands an
	// effect premultiplied input and reads its output the same way. Grain added
	// at full strength is grain on the straight colour times 1/alpha, and where
	// alpha is 0 it is light the host composites over whatever is underneath:
	// a keyed clip's transparent areas came out hissing. Scaled, it is the same
	// grain on the straight colour at any coverage, and nothing at all where
	// there is no picture. Alpha is exactly 1.0 on an opaque clip, so this is a
	// multiply by one there. \`--transparent\` holds it.
	//
	// ☠️ The index is built from the picture plus a phase wrapped on the CPU,
	// never from absolute tape time. At 1920 pixels a line and a hundred lines a
	// second, an absolute index passes a float's ability to separate adjacent
	// pixels within about a minute, and the hiss freezes into blocks. See
	// Transport.h -- this is the same trap, in the one place that does not go
	// through phaseAt().
	float scanPx = floor( pic.y * lines ) * PixelsPerLine + pic.x * PixelsPerLine;
	float n = ferricValueNoise( scanPx / max( 0.5, HissWidth ) + HissPhase );
	float hissAmp = HissAmp * alpha;
	c += vec3( n * hissAmp );

	// Dropouts: a run of a line losing contact with the head. Hashed per line
	// per block so a dropout is a streak rather than a speckle, and tapered at
	// both ends because oxide does not leave in a straight edge.
	//
	// The streak is near-white STRAIGHT colour, so premultiplied it is that
	// times alpha -- the hiss's reason again. A dropout loses the picture, not
	// the matte: a white streak across a transparent area is a streak of light
	// the clip never had.
	if( DropoutP > 0.0 )
	{
		float pos = pic.x * DropBlocks + DropPhase;
		float h = ferricHash2( int( floor( pic.y * lines ) ), int( floor( pos ) ) );
		float f = fract( pos );
		float taper = smoothstep( 0.0, 0.15, f ) * smoothstep( 1.0, 0.85, f );
		c = mix( c, vec3( 0.88 * alpha ), step( h, DropoutP ) * taper );
	}

	fragColor = vec4( c, alpha );
}
//= end mirrored
`;

// kDecodeMain, source/shaders/Passes.cpp
export const DECODE_MAIN = `
//= mirrored in CpuPasses.cpp -- decodeRows
uniform sampler2D TapeTexture;   // pass two's buffer: no padding
uniform sampler2D InputTexture;  // the host's original, for the dry side of Mix
uniform vec2 InputMaxUV;
uniform int DoDecode;
uniform float MixAmount;
uniform int ShowTrace;

void main()
{
	vec4 wet = texture( TapeTexture, uv );
	vec3 c = wet.rgb;

	if( DoDecode == 1 )
		c = ferricDecode( c, ferricScanAt( TapeTexture, uv, vec2( 1.0 ) ) );

	vec4 dry = texture( InputTexture, uv * InputMaxUV );

	vec3 result = mix( dry.rgb, c, MixAmount );
	float alpha = mix( dry.a, wet.a, MixAmount );

	// The overlay is drawn AFTER the mix and is not subject to it. A diagnostic
	// that fades out with the control it is there to help you set would be worse
	// than no diagnostic.
	if( ShowTrace == 1 )
	{
		vec4 trace = ferricTrace( uv );
		result = mix( result, trace.rgb, trace.a );
		alpha = max( alpha, trace.a );
	}

	fragColor = vec4( result, alpha );
}
//= end mirrored
`;

// kTraceFunctions, source/shaders/Passes.cpp
export const TRACE_FUNCTIONS = `
//= mirrored in CpuPasses.cpp -- rect, digit, meter and trace
uniform float TraceBass;
uniform float TraceMid;
uniform float TraceHigh;
uniform float TraceLevel;
uniform float TraceBeat;
uniform float TraceWfPercent;
uniform float TraceAspect;      // width / height

float ferricRect( vec2 p, vec4 r )
{
	return step( r.x, p.x ) * step( p.x, r.z ) * step( r.y, p.y ) * step( p.y, r.w );
}

/// One seven-segment digit in a 0..1 cell. Bits: a b c d e f g = 1 2 4 8 16 32 64.
float ferricDigit( vec2 p, int d )
{
	int masks[ 10 ] = int[ 10 ]( 63, 6, 91, 79, 102, 109, 125, 7, 127, 111 );
	if( p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 )
		return 0.0;

	int m = masks[ clamp( d, 0, 9 ) ];
	float on = 0.0;

	if( ( m & 1 ) != 0 )  on = max( on, ferricRect( p, vec4( 0.20, 0.84, 0.80, 0.94 ) ) );
	if( ( m & 2 ) != 0 )  on = max( on, ferricRect( p, vec4( 0.80, 0.52, 0.90, 0.88 ) ) );
	if( ( m & 4 ) != 0 )  on = max( on, ferricRect( p, vec4( 0.80, 0.12, 0.90, 0.48 ) ) );
	if( ( m & 8 ) != 0 )  on = max( on, ferricRect( p, vec4( 0.20, 0.06, 0.80, 0.16 ) ) );
	if( ( m & 16 ) != 0 ) on = max( on, ferricRect( p, vec4( 0.10, 0.12, 0.20, 0.48 ) ) );
	if( ( m & 32 ) != 0 ) on = max( on, ferricRect( p, vec4( 0.10, 0.52, 0.20, 0.88 ) ) );
	if( ( m & 64 ) != 0 ) on = max( on, ferricRect( p, vec4( 0.20, 0.45, 0.80, 0.55 ) ) );

	return on;
}

float ferricMeter( vec2 p, vec4 box, float value )
{
	float inside = ferricRect( p, box );
	float t = ( p.y - box.y ) / max( 1e-5, box.w - box.y );
	return inside * step( t, clamp( value, 0.0, 1.0 ) );
}

/// Returns colour in rgb and coverage in a, in GL uv space.
vec4 ferricTrace( vec2 guv )
{
	// Bottom left, in GL uv where y = 0 is the bottom.
	vec4 panel = vec4( 0.03, 0.04, 0.45, 0.50 );
	if( ferricRect( guv, panel ) < 0.5 )
		return vec4( 0.0 );

	vec2 p = ( guv - panel.xy ) / ( panel.zw - panel.xy );

	vec3 col = vec3( 0.04, 0.05, 0.06 );
	float a = 0.92;

	//-------------------------------------------------------------- the plot
	// The plot's x axis is position DOWN the picture, top to bottom. Its y axis
	// is the error, centred, spanning +/- 1.5 so a fully wound transport still
	// fits on the graticule instead of clipping against the top of it.
	vec4 plot = vec4( 0.05, 0.42, 0.95, 0.95 );
	if( ferricRect( p, plot ) > 0.5 )
	{
		float px = ( p.x - plot.x ) / ( plot.z - plot.x );
		float py = ( p.y - plot.y ) / ( plot.w - plot.y );

		col = vec3( 0.07, 0.08, 0.10 );

		// Centre line, and the two-thirds graticule.
		if( abs( py - 0.5 ) < 0.006 )
			col = vec3( 0.34, 0.36, 0.39 );
		// +/- 0.5 and +/- 1.0 on a +/- 1.5 scale.
		if( abs( abs( py - 0.5 ) - ( 1.0 / 6.0 ) ) < 0.004 )
			col = vec3( 0.20, 0.21, 0.24 );
		if( abs( abs( py - 0.5 ) - ( 1.0 / 3.0 ) ) < 0.004 )
			col = vec3( 0.20, 0.21, 0.24 );

		// The error at that scanline, sampled at the middle of the line so the
		// within-line stretch does not tilt the trace.
		// Full scale is +/- 1.5 error units, with the graticule at +/- 0.5 and
		// +/- 1.0, so a reading can be taken off it rather than merely looked at.
		//
		// The first version ran to +/- 3 for headroom and an ordinary transport
		// drew a flat line across the middle -- a diagnostic scaled for a
		// setting nobody uses reads as a broken diagnostic. The components sum,
		// so a transport with everything wound up can still run off the top;
		// that is a picture already visibly coming apart, and clipping the trace
		// costs nothing it was going to tell anybody.
		float v = ferricError( ferricTapeOffset( vec2( 0.5, px ) ) ).x;
		float ty = 0.5 - clamp( v / 3.0, -0.5, 0.5 );

		// A line rather than a point: the trace has to survive a slope of many
		// units per pixel, which is exactly what scrape flutter is.
		float vNext = ferricError( ferricTapeOffset( vec2( 0.5, min( 1.0, px + 0.004 ) ) ) ).x;
		float tyNext = 0.5 - clamp( vNext / 3.0, -0.5, 0.5 );
		float lo = min( ty, tyNext ) - 0.006;
		float hi = max( ty, tyNext ) + 0.006;

		if( py >= lo && py <= hi )
			col = vec3( 0.45, 0.95, 0.62 );
	}

	//------------------------------------------------------------- the meters
	// Bass, mid, high, level, beat -- so "is it hearing anything?" is answerable
	// without leaving the host.
	float meters = 0.0;
	meters = max( meters, ferricMeter( p, vec4( 0.05, 0.05, 0.10, 0.34 ), TraceBass ) );
	meters = max( meters, ferricMeter( p, vec4( 0.12, 0.05, 0.17, 0.34 ), TraceMid ) );
	meters = max( meters, ferricMeter( p, vec4( 0.19, 0.05, 0.24, 0.34 ), TraceHigh ) );
	meters = max( meters, ferricMeter( p, vec4( 0.26, 0.05, 0.31, 0.34 ), TraceLevel ) );
	meters = max( meters, ferricMeter( p, vec4( 0.33, 0.05, 0.38, 0.34 ), TraceBeat ) );
	if( meters > 0.5 )
		col = vec3( 0.35, 0.62, 0.95 );

	//----------------------------------------------------------- the readout
	// Weighted wow and flutter, as D.DD. Clamped at 9.99 because a transport
	// past that is not being measured any more, it is being enjoyed.
	float wf = clamp( TraceWfPercent, 0.0, 9.99 );
	int d0 = int( wf );
	int d1 = int( wf * 10.0 ) - d0 * 10;
	int d2 = int( wf * 100.0 ) - d0 * 100 - d1 * 10;

	// ⚠️ Digit cells are shaped in PANEL space, which is not square and is not
	// the frame's shape either, so the correction is two conversions and not one.
	//
	// A cell \`cw\` wide in panel space is \`cw * panelW * frameW\` pixels across;
	// \`ch\` tall is \`ch * panelH * frameH\` pixels down. Wanting a digit 1.6 times
	// as tall as it is wide therefore means multiplying by the panel's aspect AND
	// by the frame's -- and the first version of this divided by the frame's,
	// which produced glyphs twenty-one pixels wide and six tall, smeared across
	// the bottom of the panel and unreadable. It looked like a blending bug.
	float cw = 0.060;
	float ch = 1.6 * cw * ( ( panel.z - panel.x ) / ( panel.w - panel.y ) ) * TraceAspect;
	float base = 0.05;

	float glyph = 0.0;
	glyph = max( glyph, ferricDigit( ( p - vec2( 0.50, base ) ) / vec2( cw, ch ), d0 ) );
	glyph = max( glyph, ferricRect( p, vec4( 0.565, base + 0.04 * ch, 0.580, base + 0.14 * ch ) ) );
	glyph = max( glyph, ferricDigit( ( p - vec2( 0.59, base ) ) / vec2( cw, ch ), d1 ) );
	glyph = max( glyph, ferricDigit( ( p - vec2( 0.66, base ) ) / vec2( cw, ch ), d2 ) );

	if( glyph > 0.5 )
		col = vec3( 0.95, 0.86, 0.42 );

	return vec4( col, a );
}
//= end mirrored
`;
