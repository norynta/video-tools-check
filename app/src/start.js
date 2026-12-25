// Opens the tools in the phone's language
const have = document.body.dataset.langs.split(' '), l = (localStorage.getItem('lang') || navigator.language || 'en').slice(0, 2); location.replace(`/try/video/${have.includes(l) && l !== 'en' ? l + '/' : ''}index.html`);
