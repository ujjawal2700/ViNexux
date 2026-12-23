// A small swinging Christmas tree with a star, drawn off-center in a large,
// mostly empty composition like many downloaded animations.
const still = k => ({ a: 0, k });
const transform = (rotation, position = [100, 120, 0]) => ({ o: still(100), r: rotation, p: still(position), a: still([0, 0, 0]), s: still([100, 100, 100]) });
const path = v => ({ ty: 'sh', ks: still({ c: true, v, i: v.map(() => [0, 0]), o: v.map(() => [0, 0]) }) });
const fill = c => ({ ty: 'fl', c: still([...c, 1]), o: still(100), r: 1 });
const group = (...it) => ({ ty: 'gr', it: [...it, { ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) }] });
const swing = { a: 1, k: [{ t: 0, s: [-14], i: { x: [.5], y: [1] }, o: { x: [.5], y: [0] } }, { t: 30, s: [14], i: { x: [.5], y: [1] }, o: { x: [.5], y: [0] } }, { t: 60, s: [-14] }] };
export const christmasLottie = ({ color = [.1, .55, .25] } = {}) => ({
  v: '5.7.0', fr: 30, ip: 0, op: 60, w: 400, h: 400, nm: 'Tree', ddd: 0, assets: [],
  layers: [{ ddd: 0, ind: 1, ty: 4, nm: 'tree', sr: 1, ks: transform(swing), ao: 0, ip: 0, op: 60, st: 0, bm: 0, shapes: [
    group({ ty: 'el', p: still([0, -40]), s: still([18, 18]) }, fill([1, .75, .1])),
    group(path([[0, -40], [34, 30], [-34, 30]]), fill(color)),
    group(path([[-7, 30], [7, 30], [7, 44], [-7, 44]]), fill([.45, .28, .15])),
  ] }],
});
