// silent-mode fixture: on-screen text in the scene, theme fonts, a deliberate still hold in beat b
export function setup(ctx) {
  const d = document.createElement('div'); d.id = 'txt';
  d.style.cssText = "position:absolute;left:160px;top:420px;font:700 84px Manrope;color:#E8EDF2";
  const m = document.createElement('div'); m.id = 'mono';
  m.style.cssText = "position:absolute;left:160px;top:560px;font:500 34px 'JetBrains Mono';color:var(--accent)";
  m.textContent = 'sop_399_laser_lock.md · p. 2';
  document.getElementById('cards').append(d, m); ctx.d = d;
}
export function render(t, ctx) {
  const s = ctx.tj.sentences.find(s => t >= s.start && t < s.end);
  ctx.d.textContent = s ? s.show : '';
  // moves during beat a, completely still during beat b (exempted by stillOk)
  const b = ctx.timing.beat('b').start;
  ctx.d.style.transform = `translateX(${(Math.min(t, b) * 20).toFixed(1)}px)`;
}
