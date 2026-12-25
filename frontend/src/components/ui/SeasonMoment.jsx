import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { THEME_SCENES } from '../../../../shared/seasonalThemes';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import LottieBox from './LottieBox';

const KEY = 'vinexus-season-moment', FIRST = 1200, EVERY = 180000;
// Never over a page where a customer is paying, signing in or managing an account.
const quiet = pathname => /^\/(cart|checkout|account|login|register|signup|sign-in|forgot|reset|verify|auth|dealer|installer|admin)(\/|-|$)/.test(pathname);
const loadPicture = source => new Promise(resolve => { const image = new Image(); image.onload = () => resolve(true); image.onerror = () => resolve(false); image.src = source; });
const pictureOf = moment => moment.scene === 'custom' ? moment.source?.kind === 'image' ? moment.source.asset.url : null : THEME_SCENES[moment.scene].type === 'cross' ? `/season/moments/${moment.scene}.svg` : null;

function Scene({ moment, config, onEnd }) {
  const canvas = useRef(null), { type } = THEME_SCENES[moment.scene], { scene, seconds, size } = moment;
  const [ready, setReady] = useState(moment.source?.kind !== 'lottie' || scene !== 'custom');
  useEffect(() => { if (!ready || type === 'canvas') return undefined; const timer = setTimeout(onEnd, seconds * 1000 + 150); return () => clearTimeout(timer); }, [ready, type, seconds, onEnd]);
  useEffect(() => {
    if (type !== 'canvas') return undefined;
    let stop = null, ended = false;
    const colors = scene === 'gulal' ? ['#e91e78', '#ffb400', '#00a7a0', '#7b3fd3', '#3fae49', '#ff6d2e'] : [config.colors.highlight, '#ff5c8a', '#ffd257', '#5cc8ff', '#a78bff', '#7be495'];
    import('./seasonMomentCanvas').then(({ playMomentCanvas }) => { if (!ended && canvas.current) stop = playMomentCanvas(canvas.current, { scene, seconds, size, colors, onEnd }); }).catch(onEnd);
    return () => { ended = true; stop?.(); };
  }, [type, scene, seconds, size, config, onEnd]);
  const style = { '--seconds': `${seconds}s`, '--height': `${moment.height}%` };
  return <div className={`season-moment is-${scene}`} data-season-moment={scene} aria-hidden="true" style={style}>
    {type === 'canvas' && <canvas ref={canvas} />}
    {type === 'rise' && Array.from({ length: { small: 8, normal: 14, large: 20 }[size] }, (_, i) => <img key={i} src={`/season/stickers/${i % 3 === 1 ? 'lantern' : 'skylantern'}.svg`} alt="" className="season-riser" style={{ '--x': `${(i * 61.8 + 6) % 94}%`, '--delay': `${(i * .377 % 1 * seconds * .3).toFixed(2)}s`, '--scale': (.65 + i * .29 % .6).toFixed(2) }} />)}
    {type === 'cross' && <>
      {ready && scene !== 'flypast' && Array.from({ length: 18 }, (_, i) => <i key={i} className="season-glint" style={{ '--x': `${moment.direction === 'left' ? 96 - i * 5.4 : 4 + i * 5.4}%`, '--y': `${(i * 37 % 15) - 7}vh`, '--delay': `${(seconds * (.12 + i * .045)).toFixed(2)}s` }} />)}
      <div className={`season-cross is-${moment.direction} is-${size} is-${scene === 'custom' ? moment.source.kind : 'scene'}`} data-paused={ready ? undefined : ''}><div className="season-cross-path">
        {scene === 'custom' && moment.source.kind === 'emoji' ? <span className="season-emoji">{moment.source.value}</span> : scene === 'custom' && moment.source.kind === 'lottie' ? <LottieBox id={moment.source.value} onReady={ok => ok ? setReady(true) : onEnd()} /> : <img src={pictureOf(moment)} alt="" />}
      </div></div>
    </>}
  </div>;
}
export default function SeasonMoment() {
  const { theme } = useSeasonalTheme(), { pathname } = useLocation();
  const [showing, setShowing] = useState(null), playing = useRef(false), run = useRef(0);
  const config = theme.config, moment = config?.moment, preview = pathname === '/theme-preview', home = pathname === '/', blocked = quiet(pathname);
  const latest = useRef(null); useEffect(() => { latest.current = { config, moment, blocked }; });
  const stop = useCallback(() => { playing.current = false; setShowing(null); }, []);
  const start = useCallback(async () => {
    const { moment: next, config: look, blocked: busy } = latest.current;
    if (!next || next.scene === 'none' || (next.scene === 'custom' && !next.source) || busy || document.hidden || playing.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    playing.current = true; const turn = ++run.current, picture = pictureOf(next);
    if (picture && !await loadPicture(picture)) { playing.current = false; return false; }
    if (turn === run.current && playing.current) setShowing({ turn, moment: next, config: look });
    return true;
  }, []);
  const signature = moment && moment.scene !== 'none' ? `${theme.id}:${JSON.stringify(moment)}` : '', often = moment?.often;
  const allowed = !preview && !blocked && (often !== 'home' || home);
  useEffect(() => {
    if (!signature || !allowed) return undefined;
    let timer = 0, waiting = true;
    const seen = () => { try { return often === 'visit' && sessionStorage.getItem(KEY) === signature; } catch { return false; } };
    if (seen()) return undefined;
    const play = async () => { if (await start()) { waiting = false; try { sessionStorage.setItem(KEY, signature); } catch { /* It may play again on reload. */ } } };
    const queue = () => { clearTimeout(timer); if (!document.hidden && waiting) timer = setTimeout(play, FIRST); };
    queue(); document.addEventListener('visibilitychange', queue);
    const repeat = often === 'minutes' ? setInterval(start, EVERY) : 0;
    return () => { clearTimeout(timer); clearInterval(repeat); document.removeEventListener('visibilitychange', queue); };
  }, [signature, allowed, often, start]);
  useEffect(() => { if (blocked) stop(); }, [blocked, stop]);
  useEffect(() => {
    if (!preview) return undefined;
    // "Play now" in the editor restarts the moment with the settings on screen.
    const receive = event => { if (event.origin === window.location.origin && event.source === window.parent && event.data?.type === 'vinexus-theme-play') { stop(); setTimeout(start, 60); } };
    window.addEventListener('message', receive); return () => window.removeEventListener('message', receive);
  }, [preview, start, stop]);
  return showing && !blocked ? <Scene key={showing.turn} moment={showing.moment} config={showing.config} onEnd={stop} /> : null;
}
