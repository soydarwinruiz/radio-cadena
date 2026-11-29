'use strict';
const el = id => document.getElementById(id);
const say = message => { el('status').textContent = message; };
const days = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const schedules = JSON.parse(localStorage.agenda || '[]');
const selected = new Set(JSON.parse(localStorage.selection || '[]'));
const tracks = new Map();
const music = new Audio();
let db, context, active = false, running = false, mode = '', player, lastMinute, lastTrack;
const queue = [];
days.forEach((name,i) => {
  const box = document.createElement('input');
  box.type = 'checkbox'; box.value = i; box.checked = i > 0 && i < 6;
  const label = document.createElement('label');
  label.append(box,name); el('days').append(label);
});
function renderAgenda() {
  el('agenda').replaceChildren();
  for (const item of [...schedules].sort((a,b)=>a.hour.localeCompare(b.hour))) {
    const row = document.createElement('li');
    row.append([item.hour,item.days.map(i=>days[i]).join(' · '),item.title,item.sound || 'Timbre integrado'].join(' — '));
    const remove = document.createElement('button'); remove.textContent = 'Eliminar';
    remove.onclick = () => {
      schedules.splice(schedules.indexOf(item),1);
      localStorage.agenda = JSON.stringify(schedules); renderAgenda();
    };
    row.append(remove); el('agenda').append(row);
  }
}
el('form').onsubmit = e => {
  e.preventDefault();
  const repeat = [...el('days').querySelectorAll(':checked')].map(x=>Number(x.value));
  if (!repeat.length) return say('Selecciona al menos un día.');
  schedules.push({days:repeat,hour:el('hour').value,title:el('title').value.trim() || el('kind').value,sound:el('sound').value});
  localStorage.agenda = JSON.stringify(schedules); renderAgenda(); say('Horario guardado.');
};
renderAgenda();
function register(file) {
  if (tracks.has(file.name)) URL.revokeObjectURL(tracks.get(file.name));
  else {
    el('sound').add(new Option(file.name,file.name));
    const row = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.checked = selected.has(file.name);
    box.onchange = () => {
      if (box.checked) selected.add(file.name); else selected.delete(file.name);
      localStorage.selection = JSON.stringify([...selected]);
    };
    label.append(box,file.name); row.append(label); el('library').append(row);
  }
  tracks.set(file.name, URL.createObjectURL(file));
}
const open = indexedDB.open('radio-cadena',1);
open.onupgradeneeded = () => open.result.createObjectStore('audio');
open.onerror = () => say('El navegador bloqueó la biblioteca local.');
open.onsuccess = () => {
  db = open.result;
  const read = db.transaction('audio').objectStore('audio').getAll();
  read.onsuccess = () => read.result.forEach(register);
};
el('files').onchange = () => {
  if (!db) return say('Biblioteca local aún no disponible.');
  const files = [...el('files').files];
  const tx = db.transaction('audio','readwrite');
  for (const f of files) tx.objectStore('audio').put(f,f.name);
  tx.oncomplete = () => { files.forEach(register); say('Audios guardados.'); };
  tx.onabort = () => say('Error al guardar. Comprueba el espacio disponible.');
};
function stopMusic() { mode = ''; music.pause(); player?.pauseVideo?.(); }
el('stop').onclick = () => { stopMusic(); say('Música detenida.'); };
async function nextTrack() {
  let pool = [...selected].filter(n=>tracks.has(n));
  if (!pool.length) { stopMusic(); return say('Selecciona canciones de la biblioteca.'); }
  if (pool.length > 1) pool = pool.filter(n=>n !== lastTrack);
  lastTrack = pool[Math.floor(Math.random()*pool.length)];
  music.src = tracks.get(lastTrack);
  try { await music.play(); say(lastTrack); } catch { say('No se pudo reproducir la canción.'); }
}
music.onended = () => { if(mode === 'local' && !running) nextTrack(); };
el('shuffle').onclick = () => { stopMusic(); mode = 'local'; if (!running) nextTrack(); };
el('activate').onclick = async () => {
  if (active) { active = false; queue.length = 0; }
  else { context ||= new AudioContext(); await context.resume(); active = true; }
  el('activate').textContent = active ? 'Desactivar programación' : 'Activar programación';
  say(active ? 'Programación activa' : 'Programación en espera');
  tick();
};
async function playEvent(item) {
  if (item.sound) {
    if (!tracks.has(item.sound)) throw Error();
    const clip = new Audio(tracks.get(item.sound));
    await new Promise((resolve,reject) => {
      clip.onended = resolve; clip.onerror = reject; clip.play().catch(reject);
    });
  } else {
    const osc = context.createOscillator(), gain = context.createGain();
    osc.frequency.value = 740; gain.gain.setValueAtTime(.22,context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,context.currentTime + 1.6);
    osc.connect(gain); gain.connect(context.destination);
    await new Promise(done => { osc.onended = done; osc.start(); osc.stop(context.currentTime+1.6); });
  }
}
async function drain() {
  running = true; music.pause(); player?.pauseVideo?.();
  while (queue.length) {
    const item = queue.shift(); say(item.title);
    try { await playEvent(item); } catch { say('Error al reproducir ' + item.title); }
  }
  running = false;
  if (mode === 'local') {
    if (!music.src || music.ended) nextTrack(); else music.play().catch(()=>say('Reactiva la música local.'));
  } else if (mode === 'youtube') player?.playVideo?.();
}
function tick() {
  const now = new Date(), hour = now.toTimeString().slice(0,5), key = now.toDateString()+hour;
  el('clock').textContent = now.toTimeString().slice(0,8);
  if (!active || key === lastMinute) return;
  lastMinute = key;
  queue.push(...schedules.filter(i=>i.hour === hour && i.days.includes(now.getDay())));
  if (queue.length && !running) drain();
}
setInterval(tick,500); tick();
el('link').value = localStorage.youtube || '';
let api;
function loadYoutube() {
  if (window.YT?.Player) return Promise.resolve();
  if (!api) api = new Promise((resolve,reject) => {
    const tag = document.createElement('script');
    window.onYouTubeIframeAPIReady = resolve;
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => { api = null; reject(); };
    document.head.append(tag);
  });
  return api;
}
el('youtube').onclick = async () => {
  let list;
  try { list = new URL(el('link').value).searchParams.get('list'); } catch {}
  if (!list || !/^[\w-]+$/.test(list)) return say('Introduce un enlace con una lista de reproducción.');
  stopMusic(); mode = 'youtube'; localStorage.youtube = el('link').value;
  say('Cargando YouTube…');
  try { await loadYoutube(); } catch { return say('No se pudo conectar con YouTube.'); }
  if (mode !== 'youtube') return;
  player?.destroy(); let shuffled = false;
  player = new YT.Player('video',{height:270,width:480,playerVars:{listType:'playlist',list,origin:location.origin},events:{
    onReady:e=>{ if (!running && mode === 'youtube') e.target.playVideo(); },
    onStateChange:e=>{
      if (e.data !== 1) return;
      if (running || mode !== 'youtube') return e.target.pauseVideo();
      if (!shuffled && e.target.getPlaylist()?.length) {
        shuffled = true; e.target.setShuffle(true); e.target.nextVideo();
      }
    },
    onError:()=>say('YouTube no pudo reproducir el vídeo de esta lista.'),
    onAutoplayBlocked:()=>say('Pulsa reproducir en el reproductor de YouTube.')
  }});
};
