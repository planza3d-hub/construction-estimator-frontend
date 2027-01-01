// The light calculation itself (path tracing): from the camera through every
// point of the picture, and from there on as light travels: off walls, through
// panes, back from marble, until it finds a lamp, the sun or the sky.
import { FLAG } from "./scene-data";

/** How often light is followed from one surface to the next. */
const BOUNCES = 6;

export const fullScreen = "out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }";

export const trace = /* glsl */ `
precision highp usampler2D;
precision highp sampler2DArray;
precision highp samplerCube;

layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outColor;
layout(location = 2) out vec4 outShape;

/** Search tree: two texels per box. Triangles: first corner and two edges. */
uniform sampler2D nodes;
uniform int nodeCount;
uniform sampler2D triangles;
uniform usampler2D corners;
uniform sampler2D materials;
uniform sampler2DArray pictures;
uniform sampler2D largeMaps[4];
uniform sampler2D lamps;
uniform sampler2D sources;
uniform samplerCube sky;
uniform int lampCount;
uniform int glowCount;
uniform int paneCount;
uniform float skyLight;
uniform float glowGain;
uniform vec3 fogColor;
uniform vec2 size;
uniform uint pass;
uniform mat4 cameraWorld;
uniform mat4 cameraBack;
/** Only what is seen first, without its light. */
uniform bool look;
uniform int bounces;
/** Share of a room lamp that goes straight up, and of all it gives. */
uniform float lampUp;
uniform float lampGain;
uniform float clouds;

uvec4 seed;
void stir() {
  seed = seed * 1664525u + 1013904223u;
  seed.x += seed.y * seed.w; seed.y += seed.z * seed.x; seed.z += seed.x * seed.y; seed.w += seed.y * seed.z;
  seed ^= seed >> 16u;
  seed.x += seed.y * seed.w; seed.y += seed.z * seed.x; seed.z += seed.x * seed.y; seed.w += seed.y * seed.z;
}
vec4 rnd() { stir(); return vec4( seed >> 8u ) / 16777216.0; }

float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
vec3 unpackNormal( uint p ) {
  vec2 e = unpackSnorm2x16( p );
  vec3 n = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) );
  if ( n.z < 0.0 ) n.xy = ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 );
  return normalize( n );
}
ivec2 cell( int i ) { return ivec2( i & 4095, i >> 12 ); }

/**
 * The nearest triangle on the way, up to \`t\`. For a shadow any solid one will do;
 * then the answer is -2. Returns -1 when the way is free.
 */
int search( vec3 o, vec3 d, bool shadow, inout float t, out vec2 bary ) {
  vec3 inv = 1.0 / mix( d, vec3( 1e-9 ), lessThan( abs( d ), vec3( 1e-9 ) ) );
  #ifndef NO_STACK
  int stack[ 50 ];
  int top = 0;
  #endif
  int at = 0, found = -1;
  bary = vec2( 0.0 );
  for ( int guard = 0; guard < 4000; guard ++ ) {
    vec4 lo = texelFetch( nodes, cell( at * 2 ), 0 ), hi = texelFetch( nodes, cell( at * 2 + 1 ), 0 );
    vec3 a = ( lo.xyz - o ) * inv, b = ( hi.xyz - o ) * inv;
    vec3 near = min( a, b ), far = max( a, b );
    float enter = max( max( near.x, near.y ), max( near.z, 0.0 ) ), leave = min( min( far.x, far.y ), min( far.z, t ) );
    if ( enter <= leave ) {
      int k = int( lo.w ), link = int( hi.w );
      #ifdef NO_STACK
      // boxes follow one another; \`link\` of an open box is where to go on when it is missed
      if ( k >= 0 ) { at ++; continue; }
      #else
      if ( k >= 0 ) {
        bool forward = d[ k ] >= 0.0;
        stack[ top ++ ] = forward ? link : at + 1;
        at = forward ? at + 1 : link;
        continue;
      }
      #endif
      for ( int i = link; i < link - k; i ++ ) {
        vec4 p0 = texelFetch( triangles, cell( i * 3 ), 0 );
        vec3 e1 = texelFetch( triangles, cell( i * 3 + 1 ), 0 ).xyz, e2 = texelFetch( triangles, cell( i * 3 + 2 ), 0 ).xyz;
        vec3 h = cross( d, e2 );
        float det = dot( e1, h );
        if ( abs( det ) < 1e-14 ) continue;
        float f = 1.0 / det;
        vec3 q = o - p0.xyz;
        float u = f * dot( q, h );
        if ( u < -1e-5 || u > 1.00001 ) continue;
        vec3 r = cross( q, e1 );
        float v = f * dot( d, r );
        if ( v < -1e-5 || u + v > 1.00001 ) continue;
        float w = f * dot( e2, r );
        if ( w > 0.0 && w < t ) {
          if ( shadow && p0.w > 0.5 ) return -2;
          t = w; found = i; bary = vec2( u, v );
        }
      }
    }
    #ifdef NO_STACK
    at = lo.w < 0.0 ? at + 1 : int( hi.w );
    if ( at >= nodeCount ) break;
    #else
    if ( top == 0 ) break;
    at = stack[ -- top ];
    #endif
  }
  return found;
}

mat3 frame( vec3 n ) {
  float s = n.z >= 0.0 ? 1.0 : -1.0;
  float a = -1.0 / ( s + n.z );
  float b = n.x * n.y * a;
  return mat3( vec3( 1.0 + s * n.x * n.x * a, s * b, -s * n.x ), vec3( b, s + n.y * n.y * a, -n.y ), n );
}
vec4 row( int m, int k ) { return texelFetch( materials, ivec2( k, m ), 0 ); }

struct Surface {
  vec3 p; vec3 n; vec3 soft; vec3 g; vec3 color; vec3 emit; vec3 sheen;
  float alpha; float rough; float metal; float coat; float coatRough; int flags;
};

Surface surfaceAt( vec3 o, vec3 d, int tri, vec2 uvw, float t ) {
  Surface s;
  vec3 b = vec3( 1.0 - uvw.x - uvw.y, uvw );
  uvec4 c0 = texelFetch( corners, cell( tri * 3 ), 0 ), c1 = texelFetch( corners, cell( tri * 3 + 1 ), 0 ), c2 = texelFetch( corners, cell( tri * 3 + 2 ), 0 );
  vec3 e1 = texelFetch( triangles, cell( tri * 3 + 1 ), 0 ).xyz, e2 = texelFetch( triangles, cell( tri * 3 + 2 ), 0 ).xyz;
  vec3 gn = normalize( cross( e1, e2 ) );
  if ( dot( gn, d ) > 0.0 ) gn = -gn;
  int m = int( c0.w );
  vec4 r0 = row( m, 0 ), r1 = row( m, 1 ), r2 = row( m, 2 ), r3 = row( m, 3 ), r4 = row( m, 4 ), r5 = row( m, 5 );
  s.flags = int( r1.w );
  s.p = o + d * t;
  s.g = gn; // already turned towards the ray
  vec3 n = b.x * unpackNormal( c0.x ) + b.y * unpackNormal( c1.x ) + b.z * unpackNormal( c2.x );
  n = dot( n, n ) > 1e-6 ? normalize( n ) : gn;
  if ( dot( n, gn ) < 0.0 ) n = -n;
  s.soft = n;
  vec2 u0 = uintBitsToFloat( c0.yz ), u1 = uintBitsToFloat( c1.yz ), u2 = uintBitsToFloat( c2.yz );
  vec2 uv = ( b.x * u0 + b.y * u1 + b.z * u2 ) * r4.xy + r4.zw;
  s.color = r0.rgb; s.alpha = r0.a; s.emit = r1.rgb; s.rough = r2.x; s.metal = r2.y; s.coat = r2.z; s.coatRough = r2.w; s.sheen = r5.rgb;
  if ( r3.x != -1.0 ) {
    vec4 c;
    if ( r3.x >= 0.0 ) {
      c = textureLod( pictures, vec3( uv, r3.x ), 0.0 );
      c.rgb *= c.rgb;
    } else {
      // WebGL requires constant sampler indices. These maps are already linear on read.
      if ( r3.x == -2.0 ) c = textureLod( largeMaps[0], uv, 0.0 );
      else if ( r3.x == -3.0 ) c = textureLod( largeMaps[1], uv, 0.0 );
      else if ( r3.x == -4.0 ) c = textureLod( largeMaps[2], uv, 0.0 );
      else c = textureLod( largeMaps[3], uv, 0.0 );
    }
    s.color *= c.rgb;
    if ( ( s.flags & ${FLAG.cutout} ) != 0 ) s.alpha *= c.a;
  }
  if ( r3.y >= 0.0 ) {
    vec4 c = textureLod( pictures, vec3( uv, r3.y ), 0.0 );
    s.rough *= c.a;
    vec2 d1 = u1 - u0, d2 = u2 - u0;
    float det = d1.x * d2.y - d1.y * d2.x;
    if ( abs( det ) > 1e-12 ) {
      vec3 tu = ( e1 * d2.y - e2 * d1.y ) / det, tv = ( e2 * d1.x - e1 * d2.x ) / det;
      tu = tu - n * dot( tu, n ); tv = tv - n * dot( tv, n );
      if ( dot( tu, tu ) > 1e-12 && dot( tv, tv ) > 1e-12 ) {
        vec3 k = ( c.xyz * 2.0 - 1.0 ) * vec3( 0.7, 0.7, 1.0 );
        vec3 bent = normalize( normalize( tu ) * k.x * r3.z + normalize( tv ) * k.y * r3.z + n * max( k.z, 0.2 ) );
        if ( dot( bent, d ) < -0.01 ) n = bent;
      }
    }
  }
  // seen from behind because of smoothing: use the flat face
  s.n = dot( n, d ) < -0.001 ? n : gn;
  s.color = clamp( s.color, 0.0, 0.94 );
  s.rough = clamp( s.rough, 0.02, 1.0 );
  return s;
}

float fresnel( float f0, float c ) { return f0 + ( 1.0 - f0 ) * pow( 1.0 - clamp( c, 0.0, 1.0 ), 5.0 ); }

vec3 halfway( vec3 v, float a, vec2 u ) {
  vec3 h = normalize( vec3( a * v.x, a * v.y, v.z ) );
  float l = h.x * h.x + h.y * h.y;
  vec3 t1 = l > 0.0 ? vec3( -h.y, h.x, 0.0 ) / sqrt( l ) : vec3( 1.0, 0.0, 0.0 );
  vec3 t2 = cross( h, t1 );
  float r = sqrt( u.x ), phi = 6.2831853 * u.y;
  float x = r * cos( phi ), y = r * sin( phi ), k = 0.5 * ( 1.0 + h.z );
  y = ( 1.0 - k ) * sqrt( max( 0.0, 1.0 - x * x ) ) + k * y;
  vec3 n = x * t1 + y * t2 + sqrt( max( 0.0, 1.0 - x * x - y * y ) ) * h;
  return normalize( vec3( a * n.x, a * n.y, max( 0.0001, n.z ) ) );
}
float smithG1( float c, float a ) { float k = a * a; return 2.0 * c / ( c + sqrt( k + ( 1.0 - k ) * c * c ) ); }

/** Highlight of a lamp on a surface. */
float gloss( vec3 n, vec3 v, vec3 l, float rough ) {
  float a = max( 0.01, rough * rough );
  vec3 h = normalize( v + l );
  float nh = max( 0.0, dot( n, h ) ), nv = max( 0.001, dot( n, v ) ), nl = max( 0.0, dot( n, l ) );
  float k = nh * nh * ( a * a - 1.0 ) + 1.0;
  return min( 40.0, a * a / ( 3.14159265 * k * k ) * smithG1( nv, a ) * smithG1( nl, a ) / ( 4.0 * nv ) );
}

/** The sky as a lamp: softer in colour than it looks, and without its glaring spot. */
vec3 daylight( vec3 d ) {
  vec3 c = min( textureLod( sky, d, 0.0 ).rgb, vec3( 4.0 ) );
  return mix( c, vec3( lum( c ) ), 0.45 ) * skyLight;
}

float speck( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float drift( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( speck( i ), speck( i + vec2( 1.0, 0.0 ) ), f.x ), mix( speck( i + vec2( 0.0, 1.0 ) ), speck( i + 1.0 ), f.x ), f.y );
}
/** The sky as it is seen: with thin clouds by day. */
vec3 skyward( vec3 d ) {
  vec3 c = textureLod( sky, d, 0.0 ).rgb;
  if ( clouds <= 0.0 || d.y < 0.015 ) return c;
  vec2 p = d.xz / ( d.y + 0.12 ) * 1.1 + 7.3;
  p += 0.35 * vec2( drift( p * 1.7 ), drift( p * 1.7 + 9.1 ) );
  float n = 0.0, k = 0.5;
  for ( int i = 0; i < 6; i ++ ) { n += k * drift( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 3.7; k *= 0.5; }
  float cover = smoothstep( 0.47, 0.78, n ) * smoothstep( 0.015, 0.22, d.y ) * clouds;
  return mix( c, vec3( max( lum( c ) * 1.25, 0.75 ) ), cover );
}

/** One way light may arrive directly: what it would bring, from where, how far. */
struct Way { vec3 light; vec3 dir; float far; float pane; };

/** Keeps one of several ways, the stronger the likelier, so only one has to be checked for shadow. */
void consider( inout Way best, inout float all, Way w ) {
  float k = lum( w.light );
  if ( k <= 0.0 ) return;
  all += k;
  if ( rnd().x * all < k ) best = w;
}

/** Lamps and sun. */
Way fromLamps( Surface s, vec3 v, vec3 diffuse ) {
  Way way = Way( vec3( 0.0 ), vec3( 0.0 ), 0.0, -1.0 );
  if ( lampCount == 0 ) return way;
  bool cloth = ( s.flags & ${FLAG.cloth | FLAG.leaf} ) != 0;
  float all = 0.0, take = 0.0;
  vec3 dir = vec3( 0.0 ), power = vec3( 0.0 );
  float far = 0.0, spread = 0.0;
  float u = rnd().x;
  for ( int i = 0; i < lampCount; i ++ ) {
    vec4 a = texelFetch( lamps, ivec2( 0, i ), 0 ), c = texelFetch( lamps, ivec2( 1, i ), 0 );
    vec4 to = texelFetch( lamps, ivec2( 2, i ), 0 ), cone = texelFetch( lamps, ivec2( 3, i ), 0 );
    vec3 d = - to.xyz; float t = 1e5; vec3 e = c.rgb;
    if ( a.w != 1.0 ) {
      e *= lampGain;
      d = a.xyz - s.p; t = length( d ); d /= t;
      e /= max( t * t, 0.02 );
      if ( to.w > 0.0 ) { float q = clamp( 1.0 - pow( t / to.w, 4.0 ), 0.0, 1.0 ); e *= q * q; }
      if ( a.w == 0.0 ) e *= mix( lampUp, 1.0, ( 1.0 - smoothstep( -0.25, 0.35, -d.y ) ) );
      if ( a.w == 2.0 ) e *= smoothstep( cone.x, cone.y, dot( -d, to.xyz ) );
    }
    float w = lum( e ) * ( cloth ? abs( dot( s.g, d ) ) : max( 0.0, dot( s.n, d ) + 0.02 ) );
    if ( w <= 0.0 ) continue;
    all += w;
    // keeps one of them, the stronger the likelier
    float q = w / all;
    if ( u < q ) { u /= q; take = w; dir = d; power = e; far = t; spread = a.w == 1.0 ? 0.0055 : c.w / max( t, 0.1 ); }
    else u = ( u - q ) / ( 1.0 - q );
  }
  if ( take <= 0.0 ) return way;
  vec4 r = rnd();
  float ang = 6.2831853 * r.x, rad = spread * sqrt( r.y );
  mat3 f = frame( dir );
  vec3 l = normalize( dir + f[0] * cos( ang ) * rad + f[1] * sin( ang ) * rad );
  float nl = dot( s.n, l );
  bool behind = dot( s.g, l ) < 0.0;
  if ( cloth ) nl = abs( nl ) * 0.5; else if ( behind || nl <= 0.0 ) return way;
  vec3 f0 = mix( vec3( 0.04 ), s.color, s.metal );
  vec3 back = diffuse / 3.14159265 * nl;
  if ( ! behind && s.rough > 0.08 ) back += f0 * gloss( s.n, v, l, s.rough );
  way.light = power * back * all / take; way.dir = l; way.far = far - 0.02;
  return way;
}

/** Light of glowing strips (first = 0) or of the sky behind the windows (first = glowCount). */
Way fromSources( Surface s, vec3 diffuse, int first, int count, bool windows ) {
  Way way = Way( vec3( 0.0 ), vec3( 0.0 ), 0.0, -1.0 );
  if ( count == 0 ) return way;
  bool cloth = ( s.flags & ${FLAG.cloth | FLAG.leaf} ) != 0;
  float all = 0.0; vec3 at = vec3( 0.0 ), light = vec3( 0.0 ); float keep = 0.0;
  const int TRY = 6;
  for ( int k = 0; k < TRY; k ++ ) {
    vec4 r = rnd();
    int lo = 0, hi = count - 1;
    for ( int i = 0; i < 18 && lo < hi; i ++ ) {
      int mid = ( lo + hi ) / 2;
      int e = first + mid;
      if ( texelFetch( sources, ivec2( ( e % 1024 ) * 4, e / 1024 ), 0 ).w < r.x ) lo = mid + 1; else hi = mid;
    }
    int e = first + lo;
    ivec2 q = ivec2( ( e % 1024 ) * 4, e / 1024 );
    vec4 a = texelFetch( sources, q, 0 ), b = texelFetch( sources, q + ivec2( 1, 0 ), 0 ), c = texelFetch( sources, q + ivec2( 2, 0 ), 0 );
    vec3 emit = texelFetch( sources, q + ivec2( 3, 0 ), 0 ).rgb;
    float w1 = sqrt( r.y );
    vec3 p = a.xyz * ( 1.0 - w1 ) + b.xyz * w1 * ( 1.0 - r.z ) + c.xyz * w1 * r.z;
    vec3 n = cross( b.xyz - a.xyz, c.xyz - a.xyz );
    float area = length( n ) * 0.5; n /= max( 1e-9, area * 2.0 );
    vec3 d = p - s.p; float t2 = dot( d, d ); d /= sqrt( t2 );
    float cs = cloth ? abs( dot( s.n, d ) ) * 0.5 : max( 0.0, dot( s.n, d ) );
    if ( ! cloth && dot( s.g, d ) <= 0.0 ) cs = 0.0;
    float shape = cs * abs( dot( n, d ) ) / max( t2, windows ? 0.02 : 0.0025 );
    float w = shape * ( windows ? 1.0 : lum( emit ) ) * area / b.w; // b.w = chance of this triangle
    if ( w <= 0.0 ) continue;
    all += w;
    if ( r.w * all < w ) { at = p; light = windows ? vec3( 1.0 ) : emit * glowGain / lum( emit ); keep = w; }
  }
  if ( keep <= 0.0 ) return way;
  vec3 d = at - s.p; float t = length( d ); d /= t;
  // each pane has a front and a back, so each counts half
  if ( windows ) light = daylight( d ) * 0.5;
  way.light = diffuse / 3.14159265 * light * all / float( TRY );
  way.dir = d; way.far = windows ? 1e6 : t - 0.004; way.pane = windows ? t : -1.0;
  return way;
}

void main() {
  uvec2 px = uvec2( gl_FragCoord.xy );
  seed = uvec4( px, 0u, px.x * 7919u + px.y * 104729u );
  // A different starting phase per pixel, then even coverage across passes.
  vec4 phase = rnd();
  vec4 j = fract( phase + float( pass ) * vec4( 0.75487767, 0.56984029, 0.438579, 0.328173 ) );
  seed.z += pass; seed.w += pass * 15485863u;
  stir();
  // soft edge between neighbouring points
  vec2 off = vec2( j.x + j.y, j.z + j.w ) - 1.0;
  vec2 ndc = ( gl_FragCoord.xy + off * 0.75 ) / size * 2.0 - 1.0;
  vec4 far = cameraBack * vec4( ndc, 0.5, 1.0 );
  vec3 o = ( cameraWorld * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec3 d = normalize( ( cameraWorld * vec4( far.xyz / far.w, 1.0 ) ).xyz - o );

  vec3 light = vec3( 0.0 ), share = vec3( 1.0 ), color = vec3( 1.0 ), shape = vec3( 0.0 );
  float depth = 0.0, gone = 0.0;
  bool mirror = true, passed = false, first = true, last = false;
  int bounce = 0;
  // a way to a lamp that is being checked, while the path itself waits
  bool shadow = false;
  vec3 so = vec3( 0.0 ), sd = vec3( 0.0 ), bring = vec3( 0.0 );
  float left = 0.0, walked = 0.0, pane = 0.0, seenPane = 0.0;

  for ( int i = 0; i < ${BOUNCES * 2 + 16}; i ++ ) {
    float t = shadow ? left : 1e6;
    vec2 uvw;
    int tri = search( shadow ? so : o, shadow ? sd : d, shadow, t, uvw );

    if ( shadow ) {
      if ( tri >= 0 ) {
        // something light can pass
        int m = int( texelFetch( corners, cell( tri * 3 ), 0 ).w );
        int flags = int( row( m, 1 ).w );
        walked += t;
        if ( ( flags & ${FLAG.pane} ) != 0 && seenPane < 0.0 ) seenPane = walked;
        if ( ( flags & ${FLAG.glazing} ) != 0 ) bring *= 0.93;
        else if ( ( flags & ${FLAG.glass | FLAG.cloth} ) != 0 ) bring *= 1.0 - row( m, 0 ).a;
        else if ( ( flags & ${FLAG.cutout} ) != 0 ) {
          Surface s = surfaceAt( so, sd, tri, uvw, t );
          bring *= 1.0 - clamp( s.alpha, 0.0, 1.0 );
        }
        so += sd * ( t + 0.0006 ); walked += 0.0006; left -= t + 0.0006;
        if ( left > 0.0 && lum( bring ) > 1e-4 ) continue;
      }
      // a way through several windows counts for the first only
      if ( tri != -2 && ( pane < 0.0 || abs( seenPane - pane ) < 0.06 ) ) light += bring;
      shadow = false;
      if ( last ) break;
      continue;
    }

    if ( tri < 0 ) {
      if ( mirror || ! passed ) light += share * ( first ? skyward( d ) : mirror ? min( skyward( d ), vec3( 4.0 ) ) : daylight( d ) );
      break;
    }
    gone += t;
    Surface s = surfaceAt( o, d, tri, uvw, t );
    vec4 r = rnd();
    vec3 v = -d;
    if ( ( s.flags & ${FLAG.cutout} ) != 0 && s.alpha < r.x ) { o = s.p + d * 0.0006; continue; }
    if ( ( s.flags & ${FLAG.glass} ) != 0 ) {
      float back = fresnel( 0.05, dot( v, s.g ) );
      if ( first && ( s.flags & ${FLAG.pane} ) == 0 ) {
        // what is behind and what is mirrored mix: cleaned as one smooth sheet
        first = false;
        color = vec3( 1.0 ); shape = s.g; depth = gone;
        if ( look ) break;
      }
      // The near and far faces of a pane each reflect a small Fresnel
      // fraction. Stratify primary reflections so the glass settles evenly.
      if ( bounce == 0 && gone == t ) r.x = fract( phase.z + float(pass) * 0.618034 );
      if ( r.x < back ) { d = reflect( d, s.g ); o = s.p + s.g * 0.0008; mirror = true; if ( look ) { shape = s.g; depth = gone; break; } continue; }
      if ( ( s.flags & ${FLAG.glazing} ) != 0 ) {
        // Preview opacity also includes reflected sky. Treat window glass
        // as a filter here, never as a diffuse opaque painted sheet.
        share *= vec3(0.969, 0.983, 0.979);
        if ( ( s.flags & ${FLAG.pane} ) != 0 ) passed = true;
        o = s.p + d * 0.0006;
        continue;
      }
      if ( r.y > s.alpha ) { o = s.p + d * 0.0006; continue; }
    } else if ( ( s.flags & ${FLAG.cloth} ) != 0 ) {
      if ( first ) {
        // The curtain is always the guide, even for samples that pass through
        // to the sky. Normal length two identifies cloth in the noise filter.
        first = false;
        shape = s.soft * 2.0; depth = gone;
        if ( look ) break;
        r.y = fract( phase.w + float( pass ) * 0.618034 );
      }
      if ( r.y > s.alpha ) { o = s.p + d * 0.0006; continue; }
    }

    if ( ( s.flags & ${FLAG.glow} ) != 0 && mirror ) light += share * ( first ? s.emit : min( s.emit, vec3( 6.0 ) ) );

    vec3 diffuse = s.color * ( 1.0 - s.metal );
    float nv = max( 0.0, dot( s.n, v ) );
    diffuse = min( diffuse + s.sheen * 0.35 * pow( 1.0 - max( 0.0, dot( s.soft, v ) ), 4.0 ), vec3( 0.95 ) );
    if ( first ) {
      first = false;
      color = min( mix( diffuse + 0.05 + 0.05 * s.coat, vec3( 1.0 ), s.metal ), vec3( 1.0 ) );
      // Use geometry normals for the edge guide. Grain and fabric bumps
      // still affect the light, without breaking the filter into speckles.
      shape = s.soft; depth = gone;
      // haze in the distance
      float haze = smoothstep( 120.0, 420.0, gone );
      if ( haze > 0.0 ) { light += share * fogColor * haze; share *= 1.0 - haze; }
      if ( look ) break;
    }

    if ( ( s.flags & ${FLAG.glow} ) == 0 ) {
      Way best = Way( vec3( 0.0 ), vec3( 0.0 ), 0.0, -1.0 );
      float all = 0.0;
      consider( best, all, fromLamps( s, v, diffuse ) );
      if ( glowGain > 0.0 ) consider( best, all, fromSources( s, diffuse, 0, glowCount, false ) );
      consider( best, all, fromSources( s, diffuse, glowCount, paneCount, true ) );
      if ( all > 0.0 ) {
        bring = share * best.light * all / lum( best.light );
        // a single lucky ray must not leave a white dot
        float l = lum( bring ), most = bounce == 0 ? 30.0 : 4.0;
        if ( l > most ) bring *= most / l;
        shadow = l > 1e-5;
        so = s.p + ( dot( s.g, best.dir ) < 0.0 ? - s.g : s.g ) * 0.0008; sd = best.dir;
        left = best.far; pane = best.pane; walked = 0.0; seenPane = -1.0;
      }
    }
    last = bounce ++ >= bounces;

    // which way the light came from
    float coat = s.coat * fresnel( 0.04, nv );
    float shine = s.metal > 0.5 ? 1.0 : fresnel( 0.04, nv ) * ( 1.0 - 0.75 * s.rough ) + s.metal;
    if ( bounce == 1 ) {
      r.zw = fract(phase.xy + float(pass) * vec2(0.754877666, 0.569840296));
    }
    bool onCoat = r.z < coat;
    if ( onCoat || r.w < shine ) {
      float rough = onCoat ? s.coatRough : s.rough;
      float a = max( 0.0005, rough * rough );
      mat3 fr = frame( s.n );
      vec3 lv = v * fr;
      vec3 h = fr * halfway( vec3( lv.xy, max( lv.z, 0.001 ) ), a, rnd().xy );
      vec3 l = reflect( d, h );
      if ( dot( l, s.g ) <= 0.0 ) l = reflect( d, s.g );
      if ( ! onCoat ) share *= mix( vec3( 1.0 ), s.color + ( 1.0 - s.color ) * pow( 1.0 - max( 0.0, dot( v, h ) ), 5.0 ), s.metal );
      share *= smithG1( max( 0.001, dot( s.n, l ) ), a );
      d = l; mirror = true;
      o = s.p + s.g * 0.0008;
    } else {
      vec4 q = rnd();
      float ang = 6.2831853 * q.x, rad = sqrt( q.y );
      vec3 n = s.n, g = s.g;
      if ( ( s.flags & ${FLAG.cloth | FLAG.leaf} ) != 0 && q.z < 0.5 ) { n = -n; g = -g; }
      vec3 l = frame( n ) * vec3( cos( ang ) * rad, sin( ang ) * rad, sqrt( max( 0.0, 1.0 - q.y ) ) );
      if ( dot( l, g ) <= 0.0 ) last = true;
      share *= diffuse;
      d = l; mirror = false; passed = false;
      o = s.p + g * 0.0008;
    }
    if ( bounce > 1 ) {
      float live = clamp( max( share.r, max( share.g, share.b ) ), 0.05, 1.0 );
      if ( rnd().x > live ) last = true;
      share /= live;
    }
    if ( last && ! shadow ) break;
  }
  if ( any( isnan( light ) ) || any( isinf( light ) ) ) light = vec3( 0.0 );
  // the picture is cleaned without the surface colour, so patterns stay sharp
  vec3 pure = min( light / color, vec3( 200.0 ) );
  float l = lum( pure );
  outLight = vec4( pure, 1.0 );
  outColor = vec4( color, l * l );
  outShape = vec4( shape, depth );
}
`;

/** Average so far, with how uncertain each point still is. */
export const gather = /* glsl */ `
in vec2 vUv; out vec4 result; uniform sampler2D light; uniform sampler2D color;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  vec4 a = texelFetch( light, p, 0 );
  float n = max( 1.0, a.w );
  vec3 c = a.rgb / n;
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  float v = max( 0.0, texelFetch( color, p, 0 ).a / n - l * l ) / n;
  // too few rays to judge by themselves: assume a grainy point
  if ( n < 6.0 ) v = max( v, l * l * 0.5 + 0.01 );
  result = vec4( c, v );
}`;

/** One round of cleaning: averages with neighbours of the same surface that could be the same shade. */
export const clean = /* glsl */ `
in vec2 vUv; out vec4 result; uniform sampler2D light; uniform sampler2D shape; uniform int gap; uniform float strength;
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ), high = textureSize( light, 0 ) - 1;
  vec4 mid = texelFetch( light, p, 0 );
  vec4 s = texelFetch( shape, p, 0 );
  float around = 0.0, wide = 0.0;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    float w = ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 );
    around += w * texelFetch( light, clamp( p + ivec2( x, y ), ivec2( 0 ), high ), 0 ).w; wide += w;
  }
  float len = length( s.xyz );
  bool cloth = len > 1.35;
  // Nearby paths share light after each pass, so their errors are
  // correlated. Keep a small relative tolerance on smooth walls and fabric.
  float sigma = strength * sqrt( max( 0.0, around / wide ) ) * ( cloth ? 1.45 : 1.0 )
              + (0.004 + lum(mid.rgb) * 0.024) / sqrt(float(gap));
  float l0 = lum( mid.rgb );
  vec4 sum = vec4( mid.rgb, mid.w ); float all = 1.0;
  for ( int y = -2; y <= 2; y ++ ) for ( int x = -2; x <= 2; x ++ ) {
    if ( x == 0 && y == 0 ) continue;
    ivec2 q = p + ivec2( x, y ) * gap;
    if ( any( lessThan( q, ivec2( 0 ) ) ) || any( greaterThan( q, high ) ) ) continue;
    vec4 c = texelFetch( light, q, 0 ), t = texelFetch( shape, q, 0 );
    float k = ( abs( x ) == 2 ? 0.25 : abs( x ) == 1 ? 0.66 : 1.0 ) * ( abs( y ) == 2 ? 0.25 : abs( y ) == 1 ? 0.66 : 1.0 );
    float other = length( t.xyz );
    if ( cloth != (other > 1.35) ) continue;
    float angle = clamp( dot( s.xyz, t.xyz ) / max( 1e-4, len * other ), 0.0, 1.0 );
    float same = len < 1e-3 ? ( other < 1e-3 ? 1.0 : 0.0 ) : pow( angle, cloth ? 5.0 : 48.0 );
    float near = exp( - abs( s.w - t.w ) / ( 0.006 * s.w * float( gap ) * length( vec2( x, y ) ) + 1e-3 ) );
    float dist = abs(lum(c.rgb) - l0) / sigma;
    float w = k * same * near / (1.0 + dist * dist * 1.75);
    sum += vec4( c.rgb * w, c.w * w * w ); all += w;
  }
  result = vec4( sum.rgb / all, sum.w / ( all * all ) );
}`;

/** Average of one of the guides (normal and depth). */
export const divide = /* glsl */ `
in vec2 vUv; out vec4 result; uniform sampler2D a; uniform sampler2D light;
void main() { ivec2 p = ivec2( gl_FragCoord.xy ); result = texelFetch( a, p, 0 ) / max( 1.0, texelFetch( light, p, 0 ).w ); }`;

/** Puts light and surface colour together and develops the picture. */
export const develop = /* glsl */ `
in vec2 vUv; out vec4 result; uniform sampler2D light; uniform sampler2D color; uniform sampler2D count; uniform float exposure; uniform vec3 white; uniform bool raw;
void main() {
  ivec2 high = textureSize( light, 0 );
  // the picture is read from the top
  ivec2 p = raw ? ivec2( vUv * vec2( high ) ) : ivec2( int( gl_FragCoord.x ), high.y - 1 - int( gl_FragCoord.y ) );
  vec3 c = texelFetch( light, p, 0 ).rgb * texelFetch( color, p, 0 ).rgb / max( 1.0, texelFetch( count, p, 0 ).w );
  if ( raw ) { result = vec4( c, 1.0 ); return; }
  // strong light makes wood and leaves look painted; film is calmer
  c = max( vec3( 0.0 ), c * white * exposure );
  c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 0.94 );
  // Roll off highlights gradually, preserving the hue of paint and timber.
  float peak = max( c.r, max( c.g, c.b ) );
  if ( peak > 0.55 ) {
    float mapped = 1.0 - 0.45 * 0.45 / (peak - 0.1);
    c *= mapped / peak;
    c = mix( c, vec3( mapped ), 0.35 * smoothstep( 1.0, 5.0, peak ) );
  }
  c = sRGBTransferOETF( vec4( clamp( c, 0.0, 1.0 ), 1.0 ) ).rgb;
  // a little more depth between light and dark, as in a print
  result = vec4( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.31 ), 1.0 );
}`;

/** Lays the light, worked out on fewer points, over the fine picture without crossing edges. */
export const spread = /* glsl */ `
in vec2 vUv; out vec4 result; uniform sampler2D light; uniform sampler2D coarse; uniform sampler2D shape;
void main() {
  ivec2 high = textureSize( light, 0 ) - 1;
  vec4 s = texelFetch( shape, ivec2( gl_FragCoord.xy ), 0 );
  vec2 at = vUv * vec2( high + 1 ) - 0.5;
  ivec2 base = ivec2( floor( at ) );
  float len = length( s.xyz );
  vec4 sum = vec4( 0.0 ), any = vec4( 0.0 );
  for ( int y = -1; y <= 2; y ++ ) for ( int x = -1; x <= 2; x ++ ) {
    ivec2 q = base + ivec2( x, y );
    vec2 far = abs( vec2( q ) - at );
    q = clamp( q, ivec2( 0 ), high );
    float k = max( 0.0, 1.0 - far.x * 0.5 ) * max( 0.0, 1.0 - far.y * 0.5 );
    vec4 c = texelFetch( light, q, 0 ), t = texelFetch( coarse, q, 0 );
    float l = length( t.xyz );
    float same = len < 1e-3 ? ( l < 1e-3 ? 1.0 : 0.0 ) : pow( clamp( dot( s.xyz, t.xyz ) / max( 1e-4, len * l ), 0.0, 1.0 ), len > 1.35 ? 5.0 : 32.0 );
    if ( (len > 1.35) != (l > 1.35) ) same = 0.0;
    float w = k * k * same * exp( - abs( s.w - t.w ) / ( 0.02 * s.w + 1e-3 ) );
    sum += vec4( c.rgb, 1.0 ) * w; any += vec4( c.rgb, 1.0 ) * k;
  }
  result = sum.w > 1e-3 ? sum / sum.w : any / any.w;
}`;
