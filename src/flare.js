// flare.js - anamorphic lens look, as GLSL ES 3.00 strings for an existing post pass.
// Reads: fringe 3 (these replace your one scene read), streak 6, ghosts 3 = 12. Any strength at 0 skips its reads.
// Order: colour = flareScene(...)  ->  colour += flareLight(...)  ->  exposure and film response  ->  colour = flareFinish(...)
import * as THREE from 'three';

export const flareUniforms = () => ({
  uFlareStreak: { value: 0.35 },                          // horizontal streak
  uFlareGhosts: { value: 0.12 },                          // oval ghosts
  uFlareFringe: { value: 0.35 },                          // colour split at the edges
  uFlareVignette: { value: 0 },                           // off: look.js already has one. 0.35 is a good value elsewhere
  uFlareGrain: { value: 0 },                              // off: look.js already has it. 0.02 is a good value elsewhere
  uFlareThreshold: { value: 2.5 },                        // linear brightness, before exposure, where streaks begin
  uFlareLength: { value: 0.075 },                         // streak half-length, as a fraction of screen width. For longer, feed the next smaller blurred texture (double the length each step), or the six taps show as beads
  uFlareTime: { value: 0 },                               // seconds
  uFlareAspect: { value: 16 / 9 },                        // width / height, update on resize
  uFlareWarm: { value: new THREE.Vector3(1.0, 0.80, 0.56) },
  uFlareCool: { value: new THREE.Vector3(0.42, 0.62, 1.0) },
});

export const FLARE_PARS = /* glsl */`
uniform float uFlareStreak, uFlareGhosts, uFlareFringe, uFlareVignette, uFlareGrain, uFlareThreshold, uFlareLength, uFlareTime, uFlareAspect;
uniform vec3 uFlareWarm, uFlareCool;

float flareHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float flareStep( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }

// only what is far brighter than its surroundings; capped so one hot pixel cannot flash the whole line
vec3 flareHot( vec3 c ) { float l = max( c.r, max( c.g, c.b ) ); return c * min( max( l - uFlareThreshold, 0. ), 24. ) / max( l, 1e-4 ); }
`;

// 3 reads (1 when the fringe is off)
export const FLARE_SCENE = /* glsl */`
vec3 flareScene( sampler2D scene, vec2 uv ) {
  if ( uFlareFringe <= 0. ) return texture( scene, uv ).rgb;
  vec2 d = uv - .5; float r = dot( d, d ) * 2.; vec2 o = d * r * r * .010 * uFlareFringe;      // zero in the middle, only felt near the corners
  return vec3( texture( scene, uv + o ).r, texture( scene, uv ).g, texture( scene, uv - o ).b );
}
`;

// 9 reads of the blurred bright-light texture
export const FLARE_LIGHT = /* glsl */`
vec3 flareLight( sampler2D bright, vec2 uv, vec2 fragCoord ) {
  vec3 sum = vec3( 0. );
  if ( uFlareStreak > 0. ) {
    float j = ( flareStep( fragCoord ) - .5 ) * .9;                                              // a little jitter, so six taps read as one line
    for ( int i = 0; i < 3; i ++ ) {
      float t = ( float( i ) + .5 + j ) / 3., x = t * uFlareLength, w = exp( - t * 2.6 );
      vec3 tint = mix( uFlareWarm, uFlareCool, smoothstep( .05, .75, t ) ) * w;
      vec2 a = vec2( uv.x - x, uv.y ), b = vec2( uv.x + x, uv.y );
      sum += ( flareHot( texture( bright, a ).rgb ) * step( 0., a.x ) + flareHot( texture( bright, b ).rgb ) * step( b.x, 1. ) ) * tint * uFlareStreak * 1.1;
    }
  }
  if ( uFlareGhosts > 0. ) {
    vec2 c = .5 - uv;                                                                           // ghosts sit opposite the light, through the centre
    vec2 g0 = .5 + c * vec2( 2.6, 1.3 ), g1 = .5 + c * vec2( 1.5, .75 ), g2 = .5 - c * vec2( 3.4, 1.7 );   // squeezed sideways: tall ovals
    vec3 g = flareHot( texture( bright, g0 ).rgb ) * vec3( .95, .62, .34 ) * ( 1. - smoothstep( .30, .50, length( g0 - .5 ) ) )
           + flareHot( texture( bright, g1 ).rgb ) * vec3( .30, .55, .62 ) * ( 1. - smoothstep( .30, .50, length( g1 - .5 ) ) )
           + flareHot( texture( bright, g2 ).rgb ) * vec3( .45, .36, .72 ) * ( 1. - smoothstep( .30, .50, length( g2 - .5 ) ) );
    sum += g * uFlareGhosts * .22;
  }
  return sum;
}
`;

// no reads. Call on the finished 0..1 colour
export const FLARE_FINISH = /* glsl */`
vec3 flareFinish( vec3 c, vec2 uv, vec2 fragCoord ) {
  vec2 d = ( uv - .5 ) * vec2( mix( 1., uFlareAspect, .35 ), 1. );
  c *= 1. - uFlareVignette * smoothstep( .18, .95, dot( d, d ) * 1.9 );
  float n = flareHash( fragCoord + fract( uFlareTime * 7.13 ) * 517. ) + flareHash( fragCoord + 91.7 + fract( uFlareTime * 5.31 ) * 311. ) - 1.;
  float l = dot( c, vec3( .2126, .7152, .0722 ) );
  return c + n * uFlareGrain * ( 1. - l ) * ( .35 + .65 * smoothstep( 0., .12, l ) );            // strongest in the mid-darks, like film
}
`;

export const FLARE_GLSL = FLARE_PARS + FLARE_SCENE + FLARE_LIGHT + FLARE_FINISH;
