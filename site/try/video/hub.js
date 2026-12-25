import { $, track } from '../kit.js';
import { ready } from './i18n.js';
import { trendHome } from './trends.js';
await ready(); track('pageview');
const at = document.body.dataset.at || '/try/video/'; trendHome($('#trend'), Object.fromEntries([...document.querySelectorAll('.reel a')].map(a => [a.pathname.split('/').at(-2), a.querySelector('b').textContent])), at);
let ask; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('#install').hidden = false; });
$('#install').onclick = async () => { ask?.prompt(); await ask?.userChoice; $('#install').hidden = true; };
if (!window.nativeApp && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/try/video/sw.js').catch(() => {});
