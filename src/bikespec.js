// Measurements of the two-wheelers, kept apart so that the fleet list and the builder can both read them.
// where a rider touches the machine: hips, grips (left; the right mirrors it), pegs, how far they lean forward. stem and axle fix the steering axis
export const BIKE = {
  moto: { front: .73, rear: -.71, r: .31, w: [.12, .18], stem: [0, .93, .43], axle: [0, .31, .73], hip: [0, .885, -.27], grip: [.345, 1.035, .245], peg: [.215, .43, -.27], lean: .62, eye: [0, 1.4, -.24], lift: .82, len: 2.12, wid: .62, tall: 1.12 },
  scooter: { front: .62, rear: -.60, r: .235, w: [.10, .11], stem: [0, .88, .40], axle: [0, .235, .62], hip: [0, .84, -.24], grip: [.31, 1.0, .29], peg: [.14, .30, .10], lean: .2, eye: [0, 1.38, -.22], lift: .55, len: 1.78, wid: .62, tall: 1.12 },
  bicycle: { front: .57, rear: -.49, r: .345, w: [.035, .035], stem: [0, .86, .37], axle: [0, .345, .57], hip: [0, .985, -.25], grip: [.27, 1.05, .16], peg: [.12, .3, 0], lean: .26, eye: [0, 1.56, -.3], lift: .35, len: 1.78, wid: .5, tall: 1.1, crank: [0, .29, -.05], arm: .165 },
};
export const isBike = (id) => id in BIKE;
